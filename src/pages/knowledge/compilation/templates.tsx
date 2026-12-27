import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { CollapsibleSection } from '@/components/ui/collapsible-section'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ROUTES } from '@/constants'
import { useFetchDocumentList, TaskStatus } from '@/hooks/use-document-request'
import {
  useTemplateGroups,
  useDocumentCompilation,
  assignedGroups,
  toggleGroup,
} from '@/hooks/use-knowledge-compilation'
import type { CompilationGroup } from '@/api/knowledge-compilation'
import type { Document } from '@/types/api'
import { GroupForm } from './group-form'
import { useSharedModelOwner } from '@/hooks/model-owner'
import { RAPTOR_DATASET_DOC } from '@/api/knowledge-compilation'
import { DocumentStructure } from './document-structure'
import { Feedback, Pager } from './common'

type Editor = ReturnType<typeof useTemplateGroups>

function GroupEditor({
  editor,
  groups,
}: {
  editor: Editor
  groups: CompilationGroup[]
}) {
  const { t } = useTranslation()
  const [editing, edit] = useState<CompilationGroup | 'new' | null>(null)
  const [deleting, remove] = useState<CompilationGroup | null>(null)
  const start = (value: CompilationGroup | 'new') => {
    editor.save.reset()
    edit(value)
  }
  if (editing)
    return (
      <GroupForm
        editor={editor}
        group={editing === 'new' ? undefined : editing}
        done={() => edit(null)}
      />
    )
  return (
    <>
      <div className="flex flex-wrap items-center gap-space-sm">
        <Button type="button" variant="outline" onClick={() => start('new')}>
          {t('knowledge.compilation.newGroup')}
        </Button>
        {editor.save.isSuccess && (
          <output>{t('knowledge.compilation.saved')}</output>
        )}
      </div>
      {groups.length > 0 && (
        <CollapsibleSection
          title={t('knowledge.compilation.manage')}
          contentClassName="pt-space-xs"
        >
          {groups.map((group) => (
            <div
              key={group.id}
              className="flex flex-wrap items-center gap-space-xs py-space-xs"
            >
              <span className="min-w-0 flex-1 break-words">{group.name}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => start(group)}
              >
                {t('common.edit')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  editor.remove.reset()
                  remove(group)
                }}
              >
                {t('common.delete')}
              </Button>
            </div>
          ))}
        </CollapsibleSection>
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open) remove(null)
        }}
        pending={editor.remove.isPending}
        variant="destructive"
        title={t('knowledge.compilation.deleteGroup')}
        description={t('knowledge.compilation.usedByOthers')}
        onConfirm={() =>
          deleting &&
          editor.remove.mutate(deleting.id, { onSuccess: () => remove(null) })
        }
      >
        {deleting?.name}
        <Feedback error={editor.remove.error} />
      </ConfirmDialog>
    </>
  )
}
function Selection({
  id,
  doc,
  groups,
}: {
  id: string
  doc: Document
  groups: CompilationGroup[]
}) {
  const { t } = useTranslation()
  const { mutate } = useDocumentCompilation(id, doc)
  const [draft, setDraft] = useState<string[] | null>(null)
  const [confirm, ask] = useState(false)
  const assigned = assignedGroups(doc.parser_config)
  const selected =
    draft ??
    assigned.filter((item) => groups.some((group) => group.id === item))
  const missing = assigned.some(
    (item) => !groups.some((group) => group.id === item),
  )
  const running = doc.run === TaskStatus.RUNNING
  const savedSelection = mutate.isSuccess && Array.isArray(mutate.variables)
  const dirty = missing || selected.join() !== assigned.join()
  return (
    <>
      <fieldset
        className="grid gap-space-xs"
        disabled={running || mutate.isPending}
      >
        <legend className="mb-space-xs font-medium">
          {t('knowledge.compilation.group')}
        </legend>
        {!groups.length && <p>{t('knowledge.compilation.createFirst')}</p>}
        {groups.map((group) => (
          <Label
            htmlFor={'group-' + group.id}
            key={group.id}
            className="flex items-center gap-space-sm break-words"
          >
            <Checkbox
              id={'group-' + group.id}
              aria-label={group.name}
              disabled={running || mutate.isPending}
              checked={selected.includes(group.id)}
              onCheckedChange={() => {
                mutate.reset()
                setDraft(toggleGroup(groups, selected, group))
              }}
            />
            <span className="min-w-0 flex-1">{group.name}</span>
            <span className="text-xs text-fg-muted">
              {group.scope === 'file'
                ? t('knowledge.compilation.file')
                : t('knowledge.compilation.dataset')}
            </span>
          </Label>
        ))}
      </fieldset>
      {missing && <p role="alert">{t('knowledge.compilation.unavailable')}</p>}
      {(dirty || savedSelection) && (
        <p className="text-fg-muted">{t('knowledge.compilation.applyNote')}</p>
      )}
      <div className="flex flex-wrap items-center gap-space-sm">
        {running ? (
          <>
            <output>{t('knowledge.compilation.running')}</output>
            <Button
              variant="outline"
              type="button"
              onClick={() => mutate.mutate('stop')}
              disabled={mutate.isPending}
            >
              {t('knowledge.compilation.stop')}
            </Button>
          </>
        ) : dirty ? (
          <Button
            type="button"
            disabled={mutate.isPending}
            onClick={() =>
              mutate.mutate(selected, { onSuccess: () => setDraft(null) })
            }
          >
            {t('knowledge.compilation.apply')}
          </Button>
        ) : (
          <Button
            type="button"
            disabled={!selected.length || mutate.isPending}
            onClick={() => ask(true)}
          >
            {t('knowledge.compilation.parse')}
          </Button>
        )}
        {mutate.isSuccess && !running && (
          <output>
            {Array.isArray(mutate.variables)
              ? t('knowledge.compilation.saved')
              : t('knowledge.compilation.queued')}
          </output>
        )}
        {doc.run === TaskStatus.DONE &&
          !dirty &&
          !savedSelection &&
          selected.length > 0 && (
            <output>{t('knowledge.compilation.complete')}</output>
          )}
        {doc.run === TaskStatus.FAIL && !savedSelection && (
          <span role="alert">{t('knowledge.compilation.failed')}</span>
        )}
      </div>
      {!confirm && <Feedback error={mutate.error} />}
      <ConfirmDialog
        open={confirm}
        onOpenChange={ask}
        pending={mutate.isPending}
        title={t('knowledge.compilation.parse')}
        description={t('knowledge.compilation.parseNote')}
        onConfirm={() =>
          mutate.mutate('parse', { onSuccess: () => ask(false) })
        }
      >
        {doc.name}
        <Feedback error={mutate.variables === 'parse' ? mutate.error : null} />
      </ConfirmDialog>
    </>
  )
}
export function Templates({ id }: { id: string }) {
  const { t } = useTranslation()
  const shared = useSharedModelOwner()
  const editor = useTemplateGroups(!shared)
  const [page, setPage] = useState(1)
  const [documentId, choose] = useState('')
  const docs = useFetchDocumentList({
    knowledgeBaseId: id,
    page,
    page_size: 20,
  })
  const aggregate = documentId === RAPTOR_DATASET_DOC
  const datasetLabel = t('knowledge.compilation.datasetTree')
  const doc = docs.documents.find((value) => value.id === documentId)
  const groups = editor.groups.data?.groups ?? []
  return (
    <section className="flex min-w-0 flex-col gap-space-base">
      <h2 className="text-base font-semibold">
        {t('knowledge.compilation.source')}
      </h2>
      <Feedback
        error={editor.groups.error}
        retry={() => void editor.groups.refetch()}
      />
      {shared ? (
        <p className="text-fg-muted">
          {t('knowledge.compilation.accountTemplates')}
        </p>
      ) : (
        <GroupEditor editor={editor} groups={groups} />
      )}
      <Feedback error={docs.error} retry={() => void docs.refetch()} />
      {docs.isLoading || (!shared && editor.groups.isPending) ? (
        t('knowledge.common.loading')
      ) : !docs.total && !docs.isError ? (
        <p>
          {t('knowledge.compilation.noDocuments')}{' '}
          <Link
            className="underline"
            to={ROUTES.KNOWLEDGE + '/' + id + '/documents'}
          >
            {t('knowledge.compilation.openDocuments')}
          </Link>
        </p>
      ) : (
        <SelectWithSearch
          value={aggregate ? '' : documentId}
          onChange={choose}
          placeholder={t('knowledge.compilation.choose')}
          ariaLabel={t('knowledge.compilation.choose')}
          options={docs.documents.map((doc) => ({
            value: doc.id,
            label: doc.name,
          }))}
        />
      )}
      <Pager
        page={page}
        total={docs.total}
        change={(value) => {
          setPage(value)
          choose('')
        }}
      />
      <Button
        type="button"
        variant={aggregate ? 'secondary' : 'outline'}
        size="sm"
        className="self-start"
        aria-pressed={aggregate}
        onClick={() => choose(aggregate ? '' : RAPTOR_DATASET_DOC)}
      >
        {datasetLabel}
      </Button>
      {doc && !shared && editor.groups.isSuccess && (
        <Selection key={doc.id} id={id} doc={doc} groups={groups} />
      )}
      {(aggregate || doc) && (
        <DocumentStructure
          key={JSON.stringify([id, documentId])}
          id={id}
          doc={documentId}
          label={doc?.name ?? datasetLabel}
          run={doc?.run ?? ''}
        />
      )}
    </section>
  )
}
