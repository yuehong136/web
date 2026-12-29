import { wikiMode } from '@/api/knowledge-templates'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { useTemplateGroups } from '@/hooks/use-knowledge-compilation'
import { APIError } from '@/api/client-types'
import { groupPayload } from '@/api/knowledge-compilation'
import type {
  CompilationGroup,
  CompilationTemplate,
} from '@/api/knowledge-compilation'
import { WikiPreset, type WikiLayout } from './wiki-preset'
import { Feedback } from './common'
import { summaryDefaults } from '@/lib/knowledge/raptor-config'
import { TemplateFields, hasInvalidFields } from './template-fields'

// Saved names are user data. Suggest a distinct name only when adding a
// built-in, and leave manual collisions to the normal validation below.
function addTemplate(
  template: CompilationTemplate,
  suggested: string,
  names: string[],
) {
  const encoder = new TextEncoder()
  const base =
    template.display_name?.trim() || template.name?.trim() || suggested
  for (let index = 1; ; index++) {
    const suffix = index === 1 ? '' : ' ' + index
    // The server limits names to 128 UTF-8 bytes, including any suffix.
    const { read } = encoder.encodeInto(
      base,
      new Uint8Array(128 - suffix.length),
    )
    const name = base.slice(0, read).trimEnd() + suffix
    if (!names.includes(name))
      return name === (template.display_name ?? template.name)
        ? template
        : { ...template, display_name: name }
  }
}

export function GroupForm({
  group,
  initialName = '',
  editor,
  pipelineOnly = false,
  done,
}: {
  group?: CompilationGroup
  initialName?: string
  editor: ReturnType<typeof useTemplateGroups>
  pipelineOnly?: boolean
  done: (group?: CompilationGroup) => void
}) {
  const { t } = useTranslation()
  const prefix = useId()
  const { save, templates } = editor
  const error = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (save.error) error.current?.focus()
  }, [save.error])
  const [name, setName] = useState(group?.name ?? initialName)
  const [description, setDescription] = useState(group?.description ?? '')
  const [selected, select] = useState<CompilationTemplate[]>(
    group?.templates ?? [],
  )
  const edits = useRef(new Map<string, CompilationTemplate>())
  const [draft, changeDraft] = useState<WikiLayout>()
  const [step, go] = useState(0)
  const choices = [
    ...(group?.templates ?? []),
    ...(templates.data ?? []).filter(
      (item) =>
        (!pipelineOnly || item.kind !== 'wiki') &&
        !['empty', 'session_graph', 'session_essence'].includes(item.kind) &&
        !group?.templates.some((current) => current.kind === item.kind),
    ),
  ]
  const names = selected.map((item) =>
    (item.display_name ?? item.name ?? '').trim(),
  )
  const longName = (value: string) =>
    new TextEncoder().encode(value.trim()).length > 128
  const invalidNames = new Set(
    names.filter(
      (name, index) => !name || longName(name) || names.indexOf(name) !== index,
    ),
  )
  const wiki = selected.find((item) => item.kind === 'wiki')
  const savedWiki = group?.templates.find((item) => item.kind === 'wiki')
  const steps = [
    t('knowledge.compilation.details'),
    t('knowledge.compilation.configure'),
    ...(wiki ? [t('knowledge.compilation.preset')] : []),
  ]
  const last = step === steps.length - 1
  const canSubmit =
    name.trim() &&
    !longName(name) &&
    (step === 0 ||
      (selected.length &&
        !invalidNames.size &&
        !selected.some(hasInvalidFields)))
  const payload = {
    id: group?.id,
    name,
    description,
    // Built-in IDs identify choices, not saved children of this group.
    templates: selected.map(({ id, ...fields }) => {
      if (fields.kind === 'tree') {
        const settings: Record<string, unknown> = {
          ...summaryDefaults,
          max_errors: 3,
          rechunk: false,
          ...(fields.config.raptor as Record<string, unknown>),
        }
        fields.config = { ...fields.config, raptor: settings }
      }
      return group?.templates.some((item) => item.id === id)
        ? { ...fields, id }
        : fields
    }),
  }
  const replace = (next: CompilationTemplate) =>
    select(selected.map((item) => (item.id === next.id ? next : item)))
  return (
    <form
      className="grid min-w-0 gap-space-sm rounded-radius-md border border-line p-space-base"
      onInvalidCapture={(event) => {
        if (!(event.target instanceof HTMLElement)) return
        const section = event.target.closest('details')
        if (section) section.open = true
      }}
      onSubmit={(event) => {
        event.preventDefault()
        if (pipelineOnly) event.stopPropagation()
        if (save.isPending) return
        if (!canSubmit) {
          const invalid = event.currentTarget.querySelector<HTMLElement>(
            '[aria-invalid="true"]',
          )
          const section = invalid?.closest('details')
          if (section) section.open = true
          invalid?.focus()
          return
        }
        if (!last) {
          go(step + 1)
          return
        }
        save.mutate(payload, { onSuccess: done })
      }}
    >
      <ol
        className="flex flex-wrap gap-space-xs"
        aria-label={t('knowledge.compilation.steps')}
      >
        {steps.map((label, index) => (
          <li key={label}>
            <Button
              type="button"
              size="sm"
              variant={index === step ? 'secondary' : 'ghost'}
              aria-current={index === step ? 'step' : undefined}
              disabled={index >= step || save.isPending}
              onClick={() => go(index)}
            >
              {index + 1} · {label}
            </Button>
          </li>
        ))}
      </ol>
      <fieldset className="grid min-w-0 gap-space-sm" disabled={save.isPending}>
        <legend className="mb-space-xs font-medium" aria-live="polite">
          {steps[step]}
        </legend>
        {step === 0 && (
          <>
            <Label
              htmlFor={prefix + '-groupName'}
              className="grid gap-space-xs"
            >
              {t('knowledge.compilation.groupName')}
              <Input
                id={prefix + '-groupName'}
                value={name}
                aria-invalid={!!name && (!name.trim() || longName(name))}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={128}
              />
              {longName(name) && (
                <span role="alert" className="text-danger-fg">
                  {t('agents.groupNameLength')}
                </span>
              )}
            </Label>
            <Label
              htmlFor={prefix + '-description'}
              className="grid gap-space-xs"
            >
              {t('knowledge.compilation.description')}
              <Textarea
                id={prefix + '-description'}
                value={description}
                rows={3}
                className="resize-y"
                onChange={(event) => setDescription(event.target.value)}
                maxLength={1024}
              />
            </Label>
            {group && (
              <p className="text-fg-muted">
                {t('knowledge.compilation.usedByOthers')}
              </p>
            )}
          </>
        )}
        {step === 1 && (
          <>
            <p className="text-fg-muted">
              {t(
                pipelineOnly
                  ? 'knowledge.compilation.templates'
                  : 'knowledge.compilation.groupNote',
              )}
            </p>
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
                    : item.display_name?.trim() ||
                      item.name?.trim() ||
                      (item.kind === 'knowledge_graph'
                        ? t('knowledge.nav.graph')
                        : item.kind.replaceAll('_', ' '))
              const chosen = selected.find((value) => value.id === item.id)
              const disabled = selected.some(
                (value) =>
                  (value.kind === 'wiki') !== (item.kind === 'wiki') ||
                  (item.kind === 'wiki' && item.id !== value.id),
              )
              return (
                <div key={item.id} className="grid min-w-0 gap-space-xs">
                  <Label
                    htmlFor={prefix + item.id}
                    className="flex items-start gap-space-sm py-space-xs"
                  >
                    <Checkbox
                      id={prefix + item.id}
                      aria-label={title}
                      checked={!!chosen}
                      disabled={disabled || save.isPending}
                      onCheckedChange={() => {
                        if (chosen) edits.current.set(item.id, chosen)
                        select(
                          chosen
                            ? selected.filter((value) => value.id !== item.id)
                            : [
                                ...selected,
                                edits.current.get(item.id) ??
                                  (group?.templates.some(
                                    (saved) => saved.id === item.id,
                                  )
                                    ? item
                                    : addTemplate(item, title, names)),
                              ],
                        )
                      }}
                    />
                    <span className="min-w-0 break-words">
                      {title}
                      {!chosen && item.description && (
                        <span className="block text-xs text-fg-muted">
                          {item.description}
                        </span>
                      )}
                    </span>
                  </Label>
                  {chosen && (
                    <TemplateFields
                      template={chosen}
                      builtin={templates.data?.find(
                        (t) => t.kind === chosen.kind,
                      )}
                      invalidName={invalidNames.has(
                        (chosen.display_name ?? chosen.name ?? '').trim(),
                      )}
                      replace={replace}
                    />
                  )}
                </div>
              )
            })}
            {!!invalidNames.size && (
              <p role="alert" className="text-danger-fg">
                {names.some(longName)
                  ? t('agents.groupNameLength')
                  : t('knowledge.compilation.invalidNames')}
              </p>
            )}
          </>
        )}
        {step === 2 && wiki && (
          <WikiPreset
            config={wiki.config}
            originalMode={savedWiki && wikiMode(savedWiki.config)}
            draft={draft}
            changeDraft={changeDraft}
            update={(config) => replace({ ...wiki, config })}
          />
        )}
      </fieldset>
      {step > 0 && selected.length > 0 && (
        <details className="min-w-0">
          <summary className="cursor-pointer text-accent-fg focus-ring">
            {t('agents.groupPreview')}
          </summary>
          <pre className="max-h-72 overflow-auto text-xs break-all whitespace-pre-wrap">
            {JSON.stringify(groupPayload(payload), null, 2)}
          </pre>
        </details>
      )}
      {!!save.error && (
        <div ref={error} tabIndex={-1}>
          {save.error instanceof APIError &&
          save.error.message.includes(
            'Duplicated compilation template group name',
          ) ? (
            <p role="alert" className="text-sm text-danger-fg">
              {t('agents.groupNameTaken')}
            </p>
          ) : (
            <Feedback error={save.error} />
          )}
        </div>
      )}
      <div
        className={
          pipelineOnly
            ? 'sticky bottom-0 z-10 flex flex-wrap gap-space-xs border-t border-line bg-overlay py-space-sm'
            : 'flex flex-wrap gap-space-xs'
        }
      >
        {step > 0 && (
          <Button
            type="button"
            variant="outline"
            disabled={save.isPending}
            onClick={() => go(step - 1)}
          >
            {t('knowledge.compilation.previous')}
          </Button>
        )}
        <Button
          type="submit"
          disabled={save.isPending || (step > 0 && !selected.length)}
        >
          {last ? t('knowledge.common.save') : t('knowledge.compilation.next')}
        </Button>
        <Button
          type="button"
          disabled={save.isPending}
          variant="ghost"
          onClick={() => done()}
        >
          {t('knowledge.common.cancel')}
        </Button>
      </div>
    </form>
  )
}
