import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CreateDialog } from '@/components/patterns/create-dialog'
import { FileDropField } from '@/components/patterns/file-drop-field'
import { Input } from '@/components/ui/input'
import { useSuggestedName } from '@/hooks/use-suggested-name'
import { countFlowNodes, resolveLocalizedText } from '@/lib/agent'
import { importDsl } from '@/pages/agent/utils/dsl-bridge'
import { typeName } from '../agent-identity'
import { isNameTaken } from './create-agent-dialog'

const JSON_FILE = { 'application/json': ['.json'] }
/** A canvas is text; anything near this is not one. */
const MAX_SIZE = 20 * 1024 * 1024

const nameOf = (file: File) => file.name.replace(/\.json$/i, '')

/** What the file says it is. Throws when it is not an exported agent. */
async function readAgentFile(file: File) {
  const content: unknown = JSON.parse(await file.text())
  const { kind, dsl } = importDsl(content)
  const title =
    content && typeof content === 'object' && 'title' in content
      ? resolveLocalizedText(content.title as string, '')
      : ''
  return { kind, dsl, nodes: countFlowNodes({ dsl }), title: title.trim() }
}

export type AgentImport = ReturnType<typeof importDsl> & { title: string }

export function ImportAgentDialog({
  onClose,
  onImport,
}: {
  onClose: () => void
  onImport: (payload: AgentImport) => Promise<void> | void
}) {
  const { t } = useTranslation()
  const { name, setName, suggest } = useSuggestedName()
  const [file, setFile] = useState<File>()
  const [about, setAbout] =
    useState<Awaited<ReturnType<typeof readAgentFile>>>()
  const [problem, setProblem] = useState<'file' | 'contents' | 'taken'>()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  // The answer about a file that has been replaced by now is of no use.
  const reading = useRef<File>(undefined)

  const choose = async ([next]: File[]) => {
    reading.current = next
    setFile(next)
    setAbout(undefined)
    setProblem(undefined)
    setFailed(false)
    if (!next) return
    try {
      const read = await readAgentFile(next)
      if (reading.current !== next) return
      setAbout(read)
      suggest(read.title || nameOf(next))
    } catch {
      if (reading.current === next) setProblem('contents')
    }
  }

  const submit = async () => {
    setFailed(false)
    if (!file || !about || problem === 'contents') {
      if (!file) setProblem('file')
      return
    }
    setProblem(undefined)
    setPending(true)
    try {
      await onImport({
        title: name.trim() || nameOf(file),
        kind: about.kind,
        dsl: about.dsl,
      })
      onClose()
    } catch (error) {
      if (isNameTaken(error)) setProblem('taken')
      else setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <CreateDialog
      modal
      onClose={onClose}
      title={t('agents.importDialog.title')}
      description={t('agents.importDialog.description')}
      submitLabel={t('agents.importDialog.submit')}
      pending={pending}
      onSubmit={() => void submit()}
      error={failed ? t('agents.importDialog.failed') : undefined}
    >
      <FileDropField
        label={t('agents.importDialog.file')}
        files={file ? [file] : []}
        onChange={(files) => void choose(files)}
        accept={JSON_FILE}
        maxSize={MAX_SIZE}
        description={t('agents.importDialog.fileHint')}
        disabled={pending}
        note={
          about &&
          `${typeName(t, about.kind)} · ${t('agents.nodeCount', { count: about.nodes })}`
        }
        error={
          problem === 'file'
            ? t('common.fileDrop.required')
            : problem === 'contents'
              ? t('agents.importDialog.contents')
              : undefined
        }
      />
      <Input
        id="import-agent-name"
        label={t('common.name')}
        value={name}
        maxLength={255}
        placeholder={t('agents.importDialog.namePlaceholder')}
        error={problem === 'taken' ? t('agents.createDialog.taken') : undefined}
        onChange={(event) => {
          setName(event.target.value)
          if (problem === 'taken') setProblem(undefined)
        }}
      />
    </CreateDialog>
  )
}
