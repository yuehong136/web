import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ChevronDown, Plus, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useForm, useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { initialQueritValues, queritToolSettings } from '../../constant/querit'
import { useFormBinding } from '../../hooks/use-form-binding'
import { useFormValues } from '../../hooks/use-form-values'
import useGraphStore from '../../store'
import type { INextOperatorForm } from '../../types'
import {
  ApiKeyField,
  FormWrapper,
  Output,
  QueryVariable,
  transferOutputs,
} from '../components'
import { useSelectedTool } from '../tool/use-selected-tool'
import {
  parseQueritSettings,
  queritListFields,
  type QueritListField,
  type QueritValues,
} from './schema'

const labels = {
  site_include: ['flow.queritSiteInclude', 'flow.queritDomainExample'],
  site_exclude: ['flow.queritSiteExclude', 'flow.queritDomainExample'],
  country_include: ['flow.queritCountry', 'flow.queritCountryExample'],
  language_include: ['flow.queritLanguages', 'flow.queritLanguageExample'],
} as const

function FilterList({ name }: { name: QueritListField }) {
  const { t } = useTranslation()
  const form = useFormContext<QueritValues>()
  const list = useWatch({ control: form.control, name })
  const [draft, setDraft] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()
  const label = t(labels[name][0])
  function add() {
    const value = draft.trim()
    if (!value) return
    form.setValue(name, [...list, value], { shouldDirty: true })
    setDraft('')
  }
  return (
    <div className="space-y-space-xs">
      <Label className="text-sm font-medium" htmlFor={id}>
        {label}
      </Label>
      <div className="flex items-center gap-space-xs">
        <Input
          id={id}
          ref={input}
          className="min-w-0"
          placeholder={t(labels[name][1])}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={(event) => {
            if (event.relatedTarget !== button.current) add()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault()
              add()
            }
          }}
        />
        <Button
          type="button"
          ref={button}
          size="icon"
          variant="outline"
          disabled={!draft.trim()}
          aria-label={t('flow.queritAdd', { field: label })}
          onClick={() => {
            add()
            input.current?.focus()
          }}
        >
          <Plus aria-hidden="true" />
        </Button>
      </div>
      {list.length > 0 && (
        <ul className="flex flex-wrap gap-space-xs" aria-label={label}>
          {list.map((item, index) => (
            <li
              className="flex max-w-full min-w-0 items-center rounded-md bg-muted pl-space-sm text-sm"
              key={`${item}-${index}`}
            >
              <span className="break-all">{item}</span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={t('flow.queritRemove', { value: item })}
                onClick={() => {
                  form.setValue(
                    name,
                    list.filter((_, i) => i !== index),
                    { shouldDirty: true },
                  )
                  input.current?.focus()
                }}
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function QueritEditor({
  values,
  nodeId,
  toolIndex,
  path,
}: {
  values: Record<string, unknown>
  nodeId?: string
  toolIndex?: number
  path?: (string | number)[]
}) {
  const { t } = useTranslation()
  const asTool = typeof toolIndex === 'number'
  const form = useForm<QueritValues>({ defaultValues: values })
  const update = useGraphStore((state) => state.updateNodeForm)
  const fields = useWatch({ control: form.control })
  const parsed = parseQueritSettings(fields, asTool)
  const invalid = (name: keyof QueritValues) =>
    !parsed.success &&
    parsed.error.issues.some((issue) => issue.path[0] === name)
  const filterCount = queritListFields.reduce(
    (count, name) => count + (fields[name]?.length ?? 0),
    0,
  )
  const [expanded, setExpanded] = useState(
    filterCount > 0 || Boolean(fields.time_range),
  )
  const panel = useId()
  // Keep invalid edits in the panel, including intermediate numeric input.
  // A return to the initial value must still overwrite the previous edit.
  useEffect(() => {
    if (!nodeId) return
    return form.subscribe({
      formState: { values: true },
      callback: ({ values }) => {
        const next = parseQueritSettings(values, asTool)
        if (next.success)
          update(
            nodeId,
            next.data,
            typeof toolIndex === 'number'
              ? ['tools', toolIndex, 'params']
              : path,
          )
      },
    })
  }, [form, nodeId, path, asTool, toolIndex, update])
  return (
    <Form {...form}>
      <FormWrapper>
        {!asTool && <QueryVariable />}
        {invalid('query') && (
          <p role="alert" className="text-destructive text-sm">
            {t('flow.queritInvalidQuery')}
          </p>
        )}
        <ApiKeyField placeholder={t('flow.queritKeyHint')} />
        <div className="grid grid-cols-2 gap-space-sm">
          {(['count', 'chunks_per_doc'] as const).map((name) => (
            <FormField
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <FormItem className="flex min-w-0 flex-col justify-end">
                  <FormLabel>
                    {name === 'count'
                      ? t('flow.queritCount')
                      : t('flow.queritChunks')}
                  </FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={name === 'count' ? 2147483647 : 3}
                      step={1}
                      value={
                        field.value == null || Number.isNaN(field.value)
                          ? ''
                          : field.value
                      }
                      aria-invalid={invalid(name)}
                      onChange={(event) =>
                        field.onChange(event.currentTarget.valueAsNumber)
                      }
                    />
                  </FormControl>
                  {invalid(name) && (
                    <p role="alert" className="text-destructive text-sm">
                      {name === 'count'
                        ? t('flow.queritInvalidCount')
                        : t('flow.queritInvalidChunks')}
                    </p>
                  )}
                </FormItem>
              )}
            />
          ))}
        </div>
        <FormField
          control={form.control}
          name="time_range"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('flow.queritTimeRange')}</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  placeholder={t('flow.queritAnyTime')}
                  aria-invalid={invalid('time_range')}
                />
              </FormControl>
              <FormDescription
                className={
                  invalid('time_range') ? 'text-destructive' : undefined
                }
              >
                {t('flow.queritTimeHint')}
              </FormDescription>
            </FormItem>
          )}
        />
        <div className="border-y py-space-xs">
          <Button
            type="button"
            variant="ghost"
            className="w-full justify-between px-0"
            onClick={() => setExpanded(!expanded)}
            aria-controls={panel}
            aria-expanded={expanded}
          >
            {t('flow.queritFilters')}
            <span className="flex items-center gap-space-xs">
              {filterCount > 0 && filterCount}
              <ChevronDown
                aria-hidden="true"
                className={expanded ? 'rotate-180' : undefined}
              />
            </span>
          </Button>
          <div
            id={panel}
            hidden={!expanded}
            className="space-y-space-base py-space-sm"
          >
            {queritListFields.map((name) => (
              <FilterList key={name} name={name} />
            ))}
          </div>
        </div>
        {!parsed.success && (
          <output className="text-destructive block text-sm">
            {t('flow.queritInvalid')}
          </output>
        )}
        {!asTool && (
          <Output list={transferOutputs(initialQueritValues.outputs)} />
        )}
      </FormWrapper>
    </Form>
  )
}

export function QueritForm({ node }: INextOperatorForm) {
  const values = useFormValues(initialQueritValues, node)
  const binding = useFormBinding()
  const nodeId = binding?.nodeId ?? node?.id
  return (
    <QueritEditor
      key={nodeId}
      nodeId={nodeId}
      values={values}
      path={binding?.path}
    />
  )
}

export function QueritToolForm({ node }: INextOperatorForm) {
  const tool = useSelectedTool(node)
  if (!tool?.agentNodeId || typeof tool.toolIndex !== 'number') return null
  const config = tool.tool as { params?: Record<string, unknown> } | undefined
  return (
    <QueritEditor
      key={`${tool.agentNodeId}:${tool.id}:${tool.toolIndex}`}
      nodeId={tool.agentNodeId}
      toolIndex={tool.toolIndex}
      values={{ ...queritToolSettings(), ...config?.params }}
    />
  )
}
