import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { APIError } from '@/api/client'
import { skillCoreAPI } from '@/api/skill-core'
import type { CoreSpace } from '@/api/skill-core-types'
import { CreateDialog } from '@/components/patterns/create-dialog'
import { Input } from '@/components/ui/input'
import { useCoreAction } from '@/hooks/use-skill-core-request'
import { useSuggestedName } from '@/hooks/use-suggested-name'
import { SkillPackageField } from '../skill-package-field'
import { useSkillErrorText } from '../skill-shared'
import { suggestSkillName } from '../skill-upload-package'
import {
  createCoreVersion,
  prepareCoreDirectory,
  uploadCoreDirectory,
} from './core-import'

export function CoreImportDialog({
  space,
  onClose,
}: {
  space: CoreSpace
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [files, setFiles] = useState<File[]>([])
  const { name, setName, suggest } = useSuggestedName()
  const [version, setVersion] = useState('1.0.0')
  const [tried, setTried] = useState(false)
  const [saved, setSaved] = useState(0)
  const [folder, setFolder] = useState<string | null>(null)
  const [complete, setComplete] = useState(false)
  const [indexed, setIndexed] = useState(false)
  const action = useCoreAction()
  const failure = useSkillErrorText(action.error)
  const missing = (value: string) =>
    tried && !value.trim() ? t('skills.fieldRequired') : undefined

  const save = () => {
    setTried(true)
    if (!files.length || !name.trim() || !version.trim()) return
    action.mutate(async () => {
      const entries = prepareCoreDirectory(files)
      const created = await createCoreVersion(space.folder_id, name, version)
      setFolder(created.skill.id)
      await uploadCoreDirectory(created.folder.id, entries, setSaved)
      setComplete(true)
    })
  }
  const reindex = () =>
    action.mutate(async () => {
      const result = await skillCoreAPI.reindex(space.id)
      if (result.failed_count)
        throw new APIError(200, 'CORE_INDEX_PARTIAL', 'Index incomplete')
      setIndexed(true)
    })

  return (
    <CreateDialog
      onClose={onClose}
      title={t('skills.import')}
      description={t('skills.core.importDescription')}
      submitLabel={
        !folder
          ? t('skills.import')
          : complete && !indexed
            ? t(action.error ? 'skills.retryIndex' : 'skills.reindex')
            : undefined
      }
      cancelLabel={folder ? t('skills.close') : undefined}
      pending={action.isPending}
      onSubmit={folder ? reindex : save}
      error={failure}
    >
      {folder ? (
        <div
          aria-live="polite"
          className="flex flex-col gap-space-sm rounded-radius-lg bg-sunken p-space-base"
        >
          <p>
            {t(
              complete ? 'skills.core.filesSaved' : 'skills.core.partialFiles',
              { count: saved, total: files.length },
            )}
          </p>
          <p className={indexed ? 'text-success-fg' : 'text-fg-muted'}>
            {t(indexed ? 'skills.core.indexReady' : 'skills.core.indexPending')}
          </p>
          <Link
            to={`/skills/${space.id}/skills/${folder}`}
            className="underline"
          >
            {t('skills.core.inspectFiles')}
          </Link>
        </div>
      ) : (
        <>
          <SkillPackageField
            kind="directory"
            unlimited
            description={t('skills.imports.directoryPurpose')}
            files={files}
            disabled={action.isPending}
            onChange={(next) => {
              setFiles(next)
              if (next.length) suggest(suggestSkillName(next))
            }}
            error={
              tried && !files.length
                ? t('common.fileDrop.requiredFolder')
                : undefined
            }
          />
          <Input
            label={t('skills.name')}
            name="name"
            maxLength={255}
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={missing(name)}
          />
          <Input
            label={t('skills.version')}
            name="version"
            maxLength={255}
            value={version}
            onChange={(event) => setVersion(event.target.value)}
            error={missing(version)}
          />
        </>
      )}
    </CreateDialog>
  )
}
