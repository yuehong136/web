import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ROUTES } from '@/constants'
import { useFetchDocumentList, TaskStatus } from '@/hooks/use-document-request'
import {
  useTemplateGroups,
  useDocumentCompilation,
  assignedGroups,
  toggleGroup,
} from '@/hooks/use-knowledge-compilation'
import type {
  CompilationGroup,
  CompilationTemplate,
} from '@/api/knowledge-compilation'
import type { Document } from '@/types/api'
import { WikiPreset } from './wiki-preset'
import { Feedback, Links, Pager } from './common'

type Editor = ReturnType<typeof useTemplateGroups>

function GroupForm({
  group,
  editor,
  done,
}: {
  group?: CompilationGroup
  editor: Editor
  done: () => void
}) {
  const { t } = useTranslation()
  const { save, templates } = editor
  const [name, setName] = useState(group?.name ?? '')
  const [selected, select] = useState<CompilationTemplate[]>(
    group?.templates ?? [],
  )
  const choices = [
    ...(group?.templates ?? []),
    ...(templates.data ?? []).filter((item) => item.kind !== 'empty'),
  ]
  return (
    <form
      className="grid gap-space-sm rounded-radius-md border border-line p-space-base"
      onSubmit={(event) => {
        event.preventDefault()
        if (!name.trim() || !selected.length || save.isPending) return
        save.mutate(
          {
            id: group?.id,
            name,
            description: group?.description,
            templates: selected,
          },
          { onSuccess: done },
        )
      }}
    >
      <Label htmlFor="compilation-name">
        {t('knowledge.compilation.groupName')}
        <Input
          id="compilation-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          maxLength={128}
        />
      </Label>
      <fieldset className="grid gap-space-xs">
        <legend className="font-medium">
          {t('knowledge.compilation.templates')}
        </legend>
        <p className="text-fg-muted">{t('knowledge.compilation.groupNote')}</p>
        {group && (
          <p className="text-fg-muted">
            {t('knowledge.compilation.usedByOthers')}
          </p>
        )}
        {templates.isPending && t('knowledge.common.loading')}
        <Feedback
          error={templates.error}
          retry={() => void templates.refetch()}
        />
        {choices.map((item) => {
          const title =
            item.display_name && item.kind === 'session_graph'
              ? t('knowledge.compilation.conversation')
              : item.display_name && item.kind === 'session_essence'
                ? t('knowledge.compilation.synopsis')
                : item.display_name || item.name
          const chosen = selected.find((value) => value.id === item.id)
          const disabled = selected.some(
            (value) =>
              (value.kind === 'artifacts') !== (item.kind === 'artifacts') ||
              (item.kind === 'artifacts' && item.id !== value.id),
          )
          return (
            <div key={item.id}>
              <Label
                htmlFor={'builtin-' + item.id}
                className="flex items-start gap-space-sm py-space-xs"
              >
                <Checkbox
                  id={'builtin-' + item.id}
                  aria-label={title}
                  checked={!!chosen}
                  disabled={disabled}
                  onCheckedChange={() =>
                    select(
                      chosen
                        ? selected.filter((value) => value.id !== item.id)
                        : [...selected, item],
                    )
                  }
                />
                <span>
                  {title}
                  {item.description && (
                    <span className="block text-xs text-fg-muted">
                      {item.description}
                    </span>
                  )}
                </span>
              </Label>
              {chosen?.kind === 'artifacts' ? (
                <WikiPreset
                  config={chosen.config}
                  update={(config) =>
                    select(
                      selected.map((value) =>
                        value === chosen ? { ...value, config } : value,
                      ),
                    )
                  }
                />
              ) : (
                chosen && (
                  <Label htmlFor={'rules-' + item.id}>
                    {t('knowledge.compilation.rules')}
                    <Textarea
                      id={'rules-' + item.id}
                      maxLength={4096}
                      value={
                        typeof chosen.config.global_rules === 'string'
                          ? chosen.config.global_rules
                          : ''
                      }
                      onChange={(event) =>
                        select(
                          selected.map((value) =>
                            value === chosen
                              ? {
                                  ...value,
                                  config: {
                                    ...value.config,
                                    global_rules: event.target.value,
                                  },
                                }
                              : value,
                          ),
                        )
                      }
                    />
                  </Label>
                )
              )}
            </div>
          )
        })}
      </fieldset>
      <Feedback error={save.error} />
      <div className="flex flex-wrap gap-space-xs">
        <Button
          type="submit"
          disabled={save.isPending || !selected.length || !name.trim()}
        >
          {t('knowledge.common.save')}
        </Button>
        <Button
          type="button"
          disabled={save.isPending}
          variant="ghost"
          onClick={done}
        >
          {t('knowledge.common.cancel')}
        </Button>
      </div>
    </form>
  )
}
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
        <details>
          <summary className="cursor-pointer">
            {t('knowledge.compilation.manage')}
          </summary>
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
        </details>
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
  const { structure, mutate } = useDocumentCompilation(id, doc)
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
      {dirty && (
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
        {doc.run === TaskStatus.DONE && !dirty && selected.length > 0 && (
          <output>{t('knowledge.compilation.complete')}</output>
        )}
        {doc.run === TaskStatus.FAIL && (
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
      <div className="flex items-center justify-between border-t border-line pt-space-base">
        <h3 className="font-medium">{t('knowledge.compilation.file')}</h3>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void structure.refetch()}
        >
          {t('knowledge.common.refresh')}
        </Button>
      </div>
      <Feedback
        error={structure.error}
        retry={() => void structure.refetch()}
      />
      {structure.isPending && t('knowledge.common.loading')}
      {structure.data?.templates.length === 0 && (
        <p className="text-fg-subtle">{t('knowledge.compilation.empty')}</p>
      )}
      {structure.data?.templates.map((graph) => (
        <section key={graph.template_id}>
          <h4>{graph.template_name}</h4>
          <Links graph={graph} />
        </section>
      ))}
    </>
  )
}
export function Templates({ id }: { id: string }) {
  const { t } = useTranslation()
  const editor = useTemplateGroups()
  const [page, setPage] = useState(1)
  const [documentId, choose] = useState('')
  const docs = useFetchDocumentList({
    knowledgeBaseId: id,
    page,
    page_size: 20,
  })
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
      <GroupEditor editor={editor} groups={groups} />
      <Feedback error={docs.error} retry={() => void docs.refetch()} />
      {docs.isLoading || editor.groups.isPending ? (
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
          value={documentId}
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
      {doc && editor.groups.isSuccess && (
        <Selection key={doc.id} id={id} doc={doc} groups={groups} />
      )}
    </section>
  )
}
