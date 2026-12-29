import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { zodResolver } from '@hookform/resolvers/zod'
import { Info, Plus, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import { type Control, useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { TokenChunkerDelimiterMode } from '../chunker-constants'
import { useFormValues } from '../../hooks/use-form-values'
import { useWatchFormChange } from '../../hooks/use-watch-form-change'
import type { INextOperatorForm } from '../../types'
import { FormWrapper, Output, buildOutputList } from '../components'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { normalizeTokenChunkerFormForStore } from './utils'

const tokenChunkerSchema = z.object({
  delimiter_mode: z
    .enum([
      TokenChunkerDelimiterMode.TokenSize,
      TokenChunkerDelimiterMode.Length,
      TokenChunkerDelimiterMode.Delimiter,
      TokenChunkerDelimiterMode.One,
    ])
    .optional(),
  chunk_token_size: z.number().optional(),
  chunk_size: z.number().int().positive(),
  overlap: z.number().int().nonnegative(),
  drop_empty: z.boolean(),
  drop_duplicates: z.boolean(),
  overlapped_percent: z.number().optional(),
  delimiters: z.array(z.object({ value: z.string().optional() })).optional(),
  enable_children: z.boolean().optional(),
  children_delimiters: z
    .array(z.object({ value: z.string().optional() }))
    .optional(),
  image_table_context_window: z.number().optional(),
  outputs: z.record(z.string(), z.any()).optional(),
})

export type TokenChunkerFormValues = z.input<typeof tokenChunkerSchema>

// The normalizer supplies defaults. A deep merge would turn a saved [] back into LF.
const emptyForm = {}
const escapes: Record<string, string> = {
  n: '\n',
  r: '\r',
  t: '\t',
  s: ' ',
  '\\': '\\',
}
const displayCharacters = Object.fromEntries(
  Object.entries(escapes).map(([key, value]) => [value, '\\' + key]),
)

type DelimiterListProps = {
  soft?: boolean
  name: 'delimiters' | 'children_delimiters'
  label: string
  control: Control<TokenChunkerFormValues>
}

function DelimiterList({ name, label, control, soft }: DelimiterListProps) {
  const { t } = useTranslation()
  const fieldArray = useFieldArray({
    control,
    name,
  })

  return (
    <section className="space-y-space-sm">
      <div className="flex items-center justify-between">
        <FormLabel>{label}</FormLabel>
        <Button
          type="button"
          variant="ghost"
          aria-label={t('flow.addDelimiter', { label })}
          onClick={() => fieldArray.append({ value: '' })}
        >
          <Plus className="size-4" />
        </Button>
      </div>

      {soft && (
        <p className="text-xs text-fg-muted">
          {t(
            fieldArray.fields.length
              ? 'flow.sentenceBoundariesHint'
              : 'flow.defaultSentenceBoundaries',
          )}
        </p>
      )}
      <div className="space-y-space-sm">
        {fieldArray.fields.map((field, index) => (
          <div key={field.id} className="flex items-center gap-space-sm">
            <FormField
              control={control}
              name={`${name}.${index}.value`}
              render={({ field: { value, onChange, ...field } }) => (
                <FormItem className="min-w-0 flex-1">
                  <FormControl>
                    <Input
                      {...field}
                      aria-label={label + ' ' + (index + 1)}
                      className="font-mono"
                      defaultValue={(value ?? '').replace(
                        /[\\\n\r\t ]/g,
                        (char) => displayCharacters[char],
                      )}
                      onChange={(event) =>
                        onChange(
                          event.target.value.replace(
                            /\\([nrts\\])/g,
                            (_, key) => escapes[key],
                          ),
                        )
                      }
                      placeholder={'\\n / --- / ###'}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <Button
              type="button"
              variant="ghost"
              aria-label={t('flow.removeDelimiter', {
                label,
                index: index + 1,
              })}
              onClick={() => fieldArray.remove(index)}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
      </div>
    </section>
  )
}

export function TokenChunkerForm({ node }: INextOperatorForm) {
  const { t } = useTranslation()
  const values = normalizeTokenChunkerFormForStore(
    useFormValues(emptyForm, node),
  )

  const form = useForm<
    TokenChunkerFormValues,
    unknown,
    z.output<typeof tokenChunkerSchema>
  >({
    resolver: zodResolver(tokenChunkerSchema),
    defaultValues: values as TokenChunkerFormValues,
  })

  useWatchFormChange(node?.id, form)

  const delimiterMode = useWatch({
    control: form.control,
    name: 'delimiter_mode',
  })
  const size = useWatch({ control: form.control, name: 'chunk_size' }) ?? 256
  const enableChildren = useWatch({
    control: form.control,
    name: 'enable_children',
  })
  const outputs = useMemo(
    () => buildOutputList(form.getValues('outputs')),
    [form],
  )

  return (
    <Form {...form}>
      <FormWrapper>
        <FormField
          control={form.control}
          name="delimiter_mode"
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <SegmentedControl
                  fullWidth
                  className="grid grid-cols-2"
                  value={field.value ?? TokenChunkerDelimiterMode.TokenSize}
                  onValueChange={field.onChange}
                  options={[
                    {
                      value: TokenChunkerDelimiterMode.TokenSize,
                      label: t('flow.tokenSize', 'Token Size'),
                    },
                    {
                      value: TokenChunkerDelimiterMode.Length,
                      label: t('flow.lengthMode'),
                    },
                    {
                      value: TokenChunkerDelimiterMode.Delimiter,
                      label: t('flow.delimiters', 'Delimiters'),
                    },
                    {
                      value: TokenChunkerDelimiterMode.One,
                      label: t('flow.one', 'One'),
                    },
                  ]}
                />
              </FormControl>
            </FormItem>
          )}
        />

        {delimiterMode === TokenChunkerDelimiterMode.Length && (
          <div className="grid grid-cols-2 gap-space-sm">
            {(['chunk_size', 'overlap'] as const).map((name) => {
              const length = name === 'chunk_size'
              const max = length ? Number.MAX_SAFE_INTEGER : size - 1
              const min = length ? 1 : 0
              return (
                <FormField
                  key={name}
                  control={form.control}
                  name={name}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {length
                          ? t('flow.windowCharacters')
                          : t('flow.sharedCharacters')}
                      </FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="number"
                          min={min}
                          max={max}
                          step={1}
                          value={field.value ?? ''}
                          onChange={(event) => {
                            const input = event.target.valueAsNumber
                            if (Number.isNaN(input)) {
                              field.onChange(undefined)
                              return
                            }
                            const value = Math.max(
                              min,
                              Math.min(max, Math.trunc(input)),
                            )
                            field.onChange(value)
                            if (length && form.getValues('overlap') >= value)
                              form.setValue('overlap', value - 1, {
                                shouldDirty: true,
                              })
                          }}
                          onBlur={() => {
                            if (field.value == null)
                              field.onChange(length ? 256 : 0)
                            field.onBlur()
                          }}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              )
            })}
          </div>
        )}

        {delimiterMode === TokenChunkerDelimiterMode.TokenSize && (
          <>
            <FormField
              control={form.control}
              name="chunk_token_size"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between">
                    <FormLabel>
                      {t('flow.chunkTokenSize', 'Chunk Token Size')}
                    </FormLabel>
                    <span className="text-xs text-fg-muted">
                      {field.value ?? 512}
                    </span>
                  </div>
                  <FormControl>
                    <Slider
                      min={64}
                      max={2048}
                      step={16}
                      value={[field.value ?? 512]}
                      onValueChange={([value]) => field.onChange(value)}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="overlapped_percent"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between">
                    <FormLabel>
                      {t('flow.overlappedPercent', 'Overlapped Percent')}
                    </FormLabel>
                    <span className="text-xs text-fg-muted">
                      {field.value ?? 0}
                    </span>
                  </div>
                  <FormControl>
                    <Slider
                      min={0}
                      max={30}
                      step={1}
                      value={[field.value ?? 0]}
                      onValueChange={([value]) => field.onChange(value)}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="image_table_context_window"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between">
                    <FormLabel>
                      {t(
                        'flow.imageTableContextWindow',
                        'Image & Table Context Window',
                      )}
                    </FormLabel>
                    <span className="text-xs text-fg-muted">
                      {field.value ?? 0}
                    </span>
                  </div>
                  <FormControl>
                    <Slider
                      min={0}
                      max={256}
                      step={1}
                      value={[field.value ?? 0]}
                      onValueChange={([value]) => field.onChange(value)}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
          </>
        )}

        {(delimiterMode === TokenChunkerDelimiterMode.Delimiter ||
          delimiterMode === TokenChunkerDelimiterMode.TokenSize) && (
          <DelimiterList
            name="delimiters"
            soft={delimiterMode === TokenChunkerDelimiterMode.TokenSize}
            label={t(
              delimiterMode === TokenChunkerDelimiterMode.TokenSize
                ? 'flow.sentenceBoundaries'
                : 'flow.delimiters',
            )}
            control={form.control}
          />
        )}

        {delimiterMode === TokenChunkerDelimiterMode.One && (
          <div className="flex items-start gap-space-sm rounded-radius-md border border-line bg-sunken px-space-md py-space-sm">
            <Info className="mt-0.5 size-4 shrink-0 text-fg-muted" />
            <div className="space-y-space-2xs">
              <div className="text-sm font-medium text-fg">
                {t('flow.oneChunkTitle', 'One chunk')}
              </div>
              <p className="text-sm text-fg-muted">
                {t(
                  'flow.oneChunkDescription',
                  'Keep the upstream document content as one chunk.',
                )}
              </p>
            </div>
          </div>
        )}

        {delimiterMode !== TokenChunkerDelimiterMode.One && (
          <fieldset className="space-y-space-sm">
            {(['drop_empty', 'drop_duplicates'] as const).map((name) => (
              <FormField
                key={name}
                name={name}
                control={form.control}
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between gap-space-sm">
                    <FormLabel>
                      {name === 'drop_empty'
                        ? t('flow.dropEmptyChunks')
                        : t('flow.dropDuplicateChunks')}
                    </FormLabel>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
            ))}
            <FormField
              control={form.control}
              name="enable_children"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between rounded-radius-md border border-line px-space-sm py-space-sm">
                  <FormLabel>
                    {t(
                      'flow.enableChildrenDelimiters',
                      'Enable Children Delimiters',
                    )}
                  </FormLabel>
                  <FormControl>
                    <Switch
                      checked={Boolean(field.value)}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            {enableChildren && (
              <DelimiterList
                name="children_delimiters"
                label={t('flow.childrenDelimiters', 'Children Delimiters')}
                control={form.control}
              />
            )}
          </fieldset>
        )}

        <Output list={outputs} />
      </FormWrapper>
    </Form>
  )
}
