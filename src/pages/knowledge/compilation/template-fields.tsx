import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { ModelSelect } from '@/components/models/model-select'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { useLLMGroupedOptions } from '@/hooks/use-llm-request'
import type { CompilationTemplate } from '@/api/knowledge-compilation'

const fields = {
  entity: ['type', 'description', 'rule'],
  relation: ['type', 'description', 'rule'],
  claim: ['statement', 'subject'],
  concept: ['term', 'definition_excerpt'],
} as const
type Section = keyof typeof fields
type Block = { description?: string; fields?: Record<string, string>[] }
const sections = Object.keys(fields) as Section[]

export function hasInvalidFields(template: CompilationTemplate) {
  if (template.kind === 'tree') return false
  return sections.some((section) => {
    const block = template.config[section] as Block | undefined
    const types = new Set<string>()
    return block?.fields?.some((item) => {
      if (fields[section].some((key) => key !== 'rule' && !item[key]?.trim()))
        return true
      const type = item.type?.trim()
      if (!type) return false
      if (types.has(type)) return true
      types.add(type)
      return false
    })
  })
}

function TemplateSection({
  section,
  block,
  change,
}: {
  section: Section
  block: Block
  change: (block: Block) => void
}) {
  const { t } = useTranslation()
  const labels = {
    type: t('knowledge.compilation.fieldType'),
    description: t('knowledge.compilation.description'),
    rule: t('knowledge.compilation.fieldRule'),
    statement: t('knowledge.compilation.statement'),
    subject: t('knowledge.compilation.subject'),
    term: t('knowledge.compilation.term'),
    definition_excerpt: t('knowledge.compilation.definition'),
  }
  const rows = block.fields ?? []
  const update = (next: Record<string, string>[]) =>
    change({ ...block, fields: next })
  return (
    <details className="min-w-0 rounded-radius-md border border-line px-space-sm">
      <summary className="cursor-pointer py-space-sm font-medium focus-ring">
        {t('knowledge.compilation.' + section)} ({rows.length})
      </summary>
      <label className="grid gap-space-xs">
        {t('knowledge.compilation.sectionPrompt')}
        <Textarea
          value={block.description ?? ''}
          onChange={(e) => change({ ...block, description: e.target.value })}
        />
      </label>
      {rows.map((row, index) => (
        <fieldset
          key={index}
          className="mt-space-sm grid min-w-0 gap-space-sm border-t border-line py-space-sm"
        >
          <legend className="text-xs text-fg-muted">{index + 1}</legend>
          {fields[section].map((key) => (
            <label key={key} className="grid gap-space-xs">
              {labels[key]}
              <Textarea
                rows={key === 'type' ? 1 : 2}
                maxLength={1024}
                required={key !== 'rule'}
                value={row[key] ?? ''}
                onChange={(event) =>
                  update(
                    rows.map((item, n) =>
                      index === n
                        ? { ...row, [key]: event.target.value }
                        : item,
                    ),
                  )
                }
              />
            </label>
          ))}
          <Button
            type="button"
            className="justify-self-start"
            variant="ghost"
            size="sm"
            disabled={rows.length === 1}
            onClick={() => update(rows.filter((_, n) => n !== index))}
          >
            {t('knowledge.compilation.removeField')}
          </Button>
        </fieldset>
      ))}
      <Button
        type="button"
        className="my-space-sm"
        variant="outline"
        size="sm"
        onClick={() =>
          update([
            ...rows,
            Object.fromEntries(fields[section].map((key) => [key, ''])),
          ])
        }
      >
        {t('knowledge.compilation.addField')}
      </Button>
    </details>
  )
}

function TreeFields({
  config,
  update,
}: {
  config: Record<string, unknown>
  update: (p: Record<string, unknown>) => void
}) {
  const { t } = useTranslation()
  const tree = config.raptor as
    | {
        threshold?: number
        max_token?: number
        prompt?: string
        rechunk?: boolean
      }
    | undefined
  const change = (patch: Record<string, unknown>) =>
    update({ raptor: { ...tree, ...patch } })
  return (
    <>
      <label className="grid gap-space-xs">
        {t('knowledge.compilation.summaryPrompt')}
        <Textarea
          rows={5}
          value={tree?.prompt ?? ''}
          onChange={(e) => change({ prompt: e.target.value })}
        />
      </label>
      <label className="grid gap-space-xs">
        {t('knowledge.compilation.tokens')}
        <Input
          type="number"
          min={1}
          required
          value={tree?.max_token ?? 512}
          onChange={(e) =>
            change({ max_token: e.target.value ? Number(e.target.value) : '' })
          }
        />
      </label>
      <label className="grid gap-space-xs">
        {t('knowledge.compilation.threshold')}
        <Input
          type="number"
          min={0}
          max={1}
          step="any"
          required
          value={tree?.threshold ?? 0.1}
          onChange={(e) =>
            change({ threshold: e.target.value ? Number(e.target.value) : '' })
          }
        />
      </label>
      <Label className="flex gap-space-sm">
        <Checkbox
          checked={tree?.rechunk ?? false}
          onCheckedChange={(value) => change({ rechunk: value === true })}
        />
        {t('knowledge.compilation.rerun')}
      </Label>
    </>
  )
}
export function TemplateFields({
  template,
  replace,
}: {
  template: CompilationTemplate
  replace: (item: CompilationTemplate) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const { options, knownOptions, isLoading, isError, refetch } =
    useLLMGroupedOptions('chat')
  const config = template.config
  const update = (patch: Record<string, unknown>) =>
    replace({ ...template, config: { ...config, ...patch } })
  const invalid = hasInvalidFields(template)
  return (
    <section className="grid min-w-0 gap-space-sm rounded-radius-md bg-sunken p-space-sm">
      <label className="grid gap-space-xs">
        {t('knowledge.compilation.templateName')}
        <Input
          value={template.display_name ?? template.name ?? ''}
          maxLength={128}
          required
          onChange={(e) =>
            replace({ ...template, display_name: e.target.value })
          }
        />
      </label>
      <label className="grid gap-space-xs">
        {t('knowledge.compilation.description')}
        <Textarea
          value={template.description ?? ''}
          maxLength={1024}
          onChange={(e) =>
            replace({ ...template, description: e.target.value })
          }
        />
      </label>
      <Label htmlFor={id}>{t('knowledge.compilation.extractModel')}</Label>
      <ModelSelect
        id={id}
        options={options}
        knownOptions={knownOptions}
        loading={isLoading}
        error={isError}
        onRetry={refetch}
        placeholder={t('knowledge.compilation.tenantDefault')}
        allowClear
        value={typeof config.llm_id === 'string' ? config.llm_id : ''}
        onChange={(value) => update({ llm_id: value })}
      />
      {template.kind === 'tree' ? (
        <TreeFields config={config} update={update} />
      ) : (
        sections.map((section) => {
          const block = config[section] as Block | undefined
          return block && Array.isArray(block.fields) ? (
            <TemplateSection
              key={section}
              section={section}
              block={block}
              change={(next) => update({ [section]: next })}
            />
          ) : null
        })
      )}
      {invalid && (
        <p role="alert" className="text-danger-fg">
          {t('knowledge.compilation.invalidFields')}
        </p>
      )}
      {template.kind !== 'artifacts' && (
        <label className="grid gap-space-xs">
          {t('knowledge.compilation.rules')}
          <Textarea
            maxLength={4096}
            value={
              typeof config.global_rules === 'string' ? config.global_rules : ''
            }
            onChange={(e) => update({ global_rules: e.target.value })}
          />
        </label>
      )}
      <details className="min-w-0">
        <summary className="cursor-pointer text-accent-fg focus-ring">
          {t('knowledge.compilation.definitionPreview')}
        </summary>
        <pre className="max-h-64 overflow-auto text-xs break-words whitespace-pre-wrap">
          {JSON.stringify(config, null, 2)}
        </pre>
      </details>
    </section>
  )
}
