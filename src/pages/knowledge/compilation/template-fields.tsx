import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Slider } from '@/components/ui/slider'
import {
  DefaultRaptorPrompt,
  optionalTreeSettings,
  summaryDefaults,
  treeSettings,
} from '@/lib/knowledge/raptor-config'
import { useTranslation } from 'react-i18next'
import { ModelSelect } from '@/components/models/model-select'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { useLLMGroupedOptions } from '@/hooks/use-llm-request'
import type { CompilationTemplate } from '@/api/knowledge-compilation'
import { RechunkFields } from './rechunk-fields'

const fields = {
  entity: ['type', 'description', 'rule'],
  relation: ['type', 'description', 'rule'],
  claim: ['statement', 'subject'],
  concept: ['definition_excerpt', 'term'],
} as const
type Section = keyof typeof fields
type Block = { description?: string; fields?: Record<string, string>[] }
const sections = Object.keys(fields) as Section[]

type Synthesis = { enabled?: boolean; example?: string; compile_kwd?: string }
function synthesisFor({ kind, config }: CompilationTemplate) {
  if (
    kind !== 'session_graph' &&
    kind !== 'session_essence' &&
    !(kind === 'knowledge_graph' && config.synthesis)
  )
    return
  return (config.synthesis ?? {}) as Synthesis
}
function invalidExample(value?: Synthesis) {
  return (
    !!value?.enabled && (!value.example?.trim() || value.example.length > 4096)
  )
}

function SynthesisFields({
  value,
  change,
}: {
  value: Synthesis
  change: (next: Synthesis) => void
}) {
  const id = useId()
  const { t } = useTranslation()
  const invalid = invalidExample(value)
  return (
    <div className="grid gap-space-sm">
      <Label htmlFor={id} className="flex items-center gap-space-sm">
        <Checkbox
          id={id}
          checked={!!value.enabled}
          onCheckedChange={(enabled) =>
            change({ ...value, enabled: enabled === true })
          }
        />
        {t('knowledge.compilation.synthesize')}
      </Label>
      {value.enabled && (
        <>
          <Label htmlFor={id + '-output'}>
            {t('knowledge.compilation.synthesisOutput')}
          </Label>
          <Select
            value={value.compile_kwd ?? 'artifact_page'}
            onValueChange={(compile_kwd) => change({ ...value, compile_kwd })}
          >
            <SelectTrigger id={id + '-output'}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="essence">
                {t('knowledge.compilation.summaryOutput')}
              </SelectItem>
              <SelectItem value="artifact_page">
                {t('knowledge.compilation.articleOutput')}
              </SelectItem>
            </SelectContent>
          </Select>
          <Label htmlFor={id + '-example'}>
            {t('knowledge.compilation.synthesisExample')}
          </Label>
          <Textarea
            id={id + '-example'}
            value={value.example ?? ''}
            maxLength={4096}
            required
            aria-invalid={invalid}
            aria-describedby={invalid ? id + '-error' : undefined}
            onChange={(e) => change({ ...value, example: e.target.value })}
            className="min-h-36 resize-y"
          />
          {invalid && (
            <p id={id + '-error'} role="alert" className="text-danger-fg">
              {t('knowledge.compilation.exampleRequired')}
            </p>
          )}
        </>
      )}
    </div>
  )
}

export function hasInvalidFields(template: CompilationTemplate) {
  if (template.kind === 'tree')
    return !optionalTreeSettings.safeParse(template.config.raptor).success
  if (invalidExample(synthesisFor(template))) return true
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
  builtin,
  block,
  change,
}: {
  section: Section
  builtin?: Block
  block: Block
  change: (block: Block) => void
}) {
  const { t } = useTranslation()
  const id = useId()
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
  const types = rows.map((row) => row.type?.trim())
  const [primary, secondary] = fields[section]
  const [keys, setKeys] = useState(() => rows.map((_, index) => index))
  const examples =
    builtin?.fields?.filter(
      (row) =>
        row[primary]?.trim() &&
        !rows.some(
          (item) =>
            item[primary]?.trim() === row[primary].trim() &&
            (primary === 'type' || item[secondary] === row[secondary]),
        ),
    ) ?? []
  const update = (next: Record<string, string>[]) =>
    change({ ...block, fields: next })
  const focus = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (focus.current !== null) {
      document.getElementById(id + focus.current + primary)?.focus()
      focus.current = null
    }
  }, [keys, id, primary])
  function append(row: Record<string, string>) {
    setKeys([...keys, (keys.at(-1) ?? -1) + 1])
    update([...rows, row])
    focus.current = rows.length
  }
  function remove(index: number) {
    setKeys(keys.filter((_, n) => n !== index))
    update(rows.filter((_, n) => n !== index))
    focus.current = Math.min(index, rows.length - 2)
  }
  return (
    <details className="min-w-0 rounded-radius-md border border-line px-space-sm">
      <summary className="cursor-pointer py-space-sm font-medium focus-ring">
        {t('knowledge.compilation.' + section)} ({rows.length})
      </summary>
      <Label htmlFor={id + '-sectionPrompt'} className="grid gap-space-xs">
        {t('knowledge.compilation.sectionPrompt')}
        <Textarea
          id={id + '-sectionPrompt'}
          rows={4}
          className="resize-y"
          value={block.description ?? ''}
          onChange={(e) => change({ ...block, description: e.target.value })}
        />
      </Label>
      {rows.map((row, index) => (
        <fieldset
          key={keys[index]}
          className="mt-space-md grid min-w-0 gap-space-sm rounded-radius-md border border-line bg-surface p-space-sm focus-within:border-line-focus"
        >
          <legend className="max-w-full px-space-xs text-sm font-medium">
            <span className="flex min-w-0 items-baseline gap-space-sm">
              <span className="text-xs text-fg-muted tabular-nums">
                {index + 1}
              </span>
              <span className="truncate" title={row[primary]}>
                {row[primary]?.trim() || labels[primary]}
              </span>
            </span>
          </legend>
          {row[secondary]?.trim() && (
            <p
              className="line-clamp-2 text-xs wrap-anywhere text-fg-muted"
              title={row[secondary]}
            >
              {row[secondary]}
            </p>
          )}
          {fields[section].map((key) => (
            <Label
              key={key}
              htmlFor={id + index + key}
              className="grid gap-space-xs"
            >
              {labels[key]}
              <Textarea
                id={id + index + key}
                rows={key === 'type' ? 1 : key === 'description' ? 4 : 10}
                className={key === 'type' ? 'min-h-0 resize-y' : 'resize-y'}
                aria-invalid={
                  (key !== 'rule' && !row[key]?.trim()) ||
                  (key === 'type' && types.indexOf(types[index]) !== index)
                }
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
            </Label>
          ))}
          <Button
            type="button"
            className="w-fit"
            variant="ghost"
            size="sm"
            disabled={rows.length === 1}
            onClick={() => remove(index)}
          >
            {t('knowledge.compilation.removeField')}
          </Button>
        </fieldset>
      ))}
      {examples.length > 0 && (
        <Select
          value=""
          onValueChange={(value) => {
            const example = examples[Number(value)]
            if (value && example) append({ ...example })
          }}
        >
          <SelectTrigger
            className="mt-space-sm"
            aria-label={t('agents.groupExample')}
          >
            <SelectValue placeholder={t('agents.groupExample')} />
          </SelectTrigger>
          <SelectContent>
            {examples.map((example, index) => (
              <SelectItem key={index} value={String(index)}>
                <span
                  className="line-clamp-2 wrap-anywhere"
                  title={example[primary]}
                >
                  {example[primary]}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <Button
        type="button"
        className="my-space-sm"
        variant="outline"
        size="sm"
        onClick={() =>
          append(Object.fromEntries(fields[section].map((key) => [key, ''])))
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
  const id = useId()
  const tree = config.raptor as
    | {
        clustering_threshold?: number | ''
        clustering_ratio?: number | ''
        max_token?: number | ''
        prompt?: string
        rechunk?: boolean
      }
    | undefined
  const change = (patch: Record<string, unknown>) =>
    update({ raptor: { ...tree, ...patch } })
  const result = treeSettings.safeParse(tree ?? {})
  const invalid = (key: string) =>
    !result.success &&
    result.error.issues.some((issue) => issue.path[0] === key)
  const controls = [
    {
      key: 'clustering_threshold',
      label: t('knowledge.settings.raptor.clusteringThreshold'),
      hint: t('knowledge.settings.raptor.clusteringThresholdHint'),
    },
    {
      key: 'clustering_ratio',
      label: t('knowledge.settings.raptor.clusteringRatio'),
      hint: t('knowledge.settings.raptor.clusteringRatioHint'),
    },
  ] as const
  return (
    <>
      <Label htmlFor={id + '-summaryPrompt'} className="grid gap-space-xs">
        {t('knowledge.compilation.summaryPrompt')}
        <Textarea
          id={id + '-summaryPrompt'}
          rows={5}
          className="resize-y"
          value={tree?.prompt ?? DefaultRaptorPrompt}
          aria-invalid={invalid('prompt')}
          required
          onChange={(e) => change({ prompt: e.target.value })}
        />
      </Label>
      <Label htmlFor={id + '-tokens'} className="grid gap-space-xs">
        {t('knowledge.compilation.tokens')}
        <Input
          id={id + '-tokens'}
          type="number"
          min={512}
          max={2048}
          step={1}
          required
          aria-invalid={invalid('max_token')}
          value={tree?.max_token ?? summaryDefaults.max_token}
          onChange={(e) =>
            change({ max_token: e.target.value ? Number(e.target.value) : '' })
          }
        />
      </Label>
      <div className="grid gap-space-md border-y border-line-subtle py-space-md">
        {controls.map(({ key, label, hint }) => {
          const value = tree?.[key] ?? summaryDefaults[key]
          const field = id + '-' + key
          return (
            <div key={key} className="grid min-w-0 gap-space-xs">
              <Label htmlFor={field}>{label}</Label>
              <div className="flex min-w-0 items-center gap-space-md">
                <Slider
                  aria-label={label}
                  aria-describedby={field + '-hint'}
                  className="min-w-0 flex-1"
                  min={0}
                  max={1}
                  step={0.01}
                  value={[
                    value === ''
                      ? summaryDefaults[key]
                      : Math.min(1, Math.max(0, value)),
                  ]}
                  onValueChange={([next]) => change({ [key]: next })}
                />
                <Input
                  id={field}
                  aria-describedby={field + '-hint'}
                  aria-invalid={invalid(key)}
                  className="w-24 text-end tabular-nums"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={1}
                  step="any"
                  required
                  value={value}
                  onChange={(event) =>
                    change({
                      [key]:
                        event.target.value === ''
                          ? ''
                          : event.target.valueAsNumber,
                    })
                  }
                />
              </div>
              <p
                id={field + '-hint'}
                className="text-xs leading-relaxed text-fg-muted"
              >
                {hint}
              </p>
            </div>
          )
        })}
      </div>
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
  builtin,
  invalidName,
  replace,
}: {
  template: CompilationTemplate
  builtin?: CompilationTemplate
  invalidName: boolean
  replace: (item: CompilationTemplate) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const { options, knownOptions, isLoading, isError, refetch } =
    useLLMGroupedOptions('chat')
  const config = template.config
  const update = (patch: Record<string, unknown>) =>
    replace({ ...template, config: { ...config, ...patch } })
  const synthesis = synthesisFor(template)
  const invalid = hasInvalidFields(template) && !invalidExample(synthesis)
  return (
    <section className="grid min-w-0 gap-space-sm rounded-radius-md bg-sunken p-space-sm">
      <Label htmlFor={id + '-templateName'} className="grid gap-space-xs">
        {t('knowledge.compilation.templateName')}
        <Input
          id={id + '-templateName'}
          aria-invalid={invalidName}
          value={template.display_name ?? template.name ?? ''}
          maxLength={128}
          required
          onChange={(e) =>
            replace({ ...template, display_name: e.target.value })
          }
        />
      </Label>
      <Label htmlFor={id + '-description'} className="grid gap-space-xs">
        {t('knowledge.compilation.description')}
        <Textarea
          id={id + '-description'}
          rows={4}
          className="resize-y"
          value={template.description ?? ''}
          maxLength={1024}
          onChange={(e) =>
            replace({ ...template, description: e.target.value })
          }
        />
      </Label>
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
      <RechunkFields template={template} update={update} />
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
              builtin={builtin?.config[section] as Block | undefined}
              change={(next) => update({ [section]: next })}
            />
          ) : null
        })
      )}
      {invalid && (
        <p role="alert" className="text-danger-fg">
          {template.kind === 'tree'
            ? t('knowledge.compilation.invalidTree')
            : t('knowledge.compilation.invalidFields')}
        </p>
      )}
      {synthesis && (
        <SynthesisFields
          value={synthesis}
          change={(next) =>
            update({ kind: 'knowledge_graph', synthesis: next })
          }
        />
      )}
      {template.kind !== 'wiki' && (
        <Label htmlFor={id + '-rules'} className="grid gap-space-xs">
          {t('knowledge.compilation.rules')}
          <Textarea
            id={id + '-rules'}
            rows={8}
            className="resize-y"
            maxLength={4096}
            value={
              typeof config.global_rules === 'string' ? config.global_rules : ''
            }
            onChange={(e) => update({ global_rules: e.target.value })}
          />
        </Label>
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
