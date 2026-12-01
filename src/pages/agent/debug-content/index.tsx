import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { zodResolver } from '@hookform/resolvers/zod'
import { type ReactNode, useCallback, useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { BeginQueryType } from '../constant'
import type { BeginQuery } from '../types'
import { isRetiredWorkflowInputType } from '../utils/workflow-input-types'
import { FileUploadDirectUpload } from './uploader'

const StringFields = [
  BeginQueryType.Line,
  BeginQueryType.Paragraph,
  BeginQueryType.Options,
]

interface IProps {
  canvasId?: string
  parameters: BeginQuery[]
  ok(parameters: BeginQuery[]): void | Promise<void>
  isNext?: boolean
  loading?: boolean
  prefillValues?: boolean
  submitButtonDisabled?: boolean
  btnText?: ReactNode
  className?: string
  maxHeight?: string
}

const resolveOptionValue = (query: BeginQuery, value: unknown) => {
  if (!Array.isArray(query.options)) {
    return value
  }

  return query.options.find((item) => String(item) === String(value)) ?? value
}

const inputWidgetType = (type: string) =>
  type === 'number' || type === 'float' ? BeginQueryType.Integer : type

const DebugContent = ({
  canvasId,
  parameters,
  ok,
  isNext = true,
  loading = false,
  prefillValues = false,
  submitButtonDisabled = false,
  btnText,
  className,
  maxHeight,
}: IProps) => {
  const { t } = useTranslation()
  const hasRetiredInput = parameters.some((input) =>
    isRetiredWorkflowInputType(input.type),
  )

  const formSchemaValues = useMemo(() => {
    const obj = parameters.reduce<{
      schema: Record<string, z.ZodType>
      values: Record<string, unknown>
    }>(
      (pre, cur, idx) => {
        const type = inputWidgetType(cur.type)
        if (isRetiredWorkflowInputType(type)) {
          return pre
        }
        let fieldSchema: z.ZodType
        let value: unknown
        const initial = prefillValues ? cur.value : undefined

        if (StringFields.some((x) => x === type)) {
          fieldSchema = z.string().trim()
          if (!cur.optional) {
            fieldSchema = (fieldSchema as z.ZodString).min(1)
          }
          value =
            type === BeginQueryType.Options && initial != null
              ? String(initial)
              : typeof initial === 'string'
                ? initial
                : ''
        } else if (type === BeginQueryType.File) {
          const fileSchema = z.array(z.object({}).passthrough())
          fieldSchema = cur.optional ? fileSchema : fileSchema.min(1)
          value = Array.isArray(initial) ? initial : []
        } else if (type === BeginQueryType.Boolean) {
          fieldSchema = z.boolean()
          value = typeof initial === 'boolean' ? initial : false
        } else if (type === BeginQueryType.Integer) {
          fieldSchema = z.coerce.number()
          value =
            typeof initial === 'number' && Number.isFinite(initial)
              ? initial
              : 0
        } else {
          fieldSchema = z.any()
          value = null
        }

        if (cur.optional) {
          fieldSchema = fieldSchema.optional()
        }

        const index = idx.toString()
        pre.schema[index] = fieldSchema
        pre.values[index] = value

        return pre
      },
      { schema: {}, values: {} },
    )

    return { schema: z.object(obj.schema), values: obj.values }
  }, [parameters, prefillValues])

  const form = useForm<z.infer<typeof formSchemaValues.schema>>({
    defaultValues: formSchemaValues.values,
    resolver: zodResolver(formSchemaValues.schema),
  })

  useEffect(() => {
    form.reset(formSchemaValues.values)
  }, [form, formSchemaValues.values])

  const renderWidget = useCallback(
    (q: BeginQuery, idx: string) => {
      if (isRetiredWorkflowInputType(q.type)) {
        return (
          <div className="space-y-space-xs">
            <p className="text-sm font-medium text-fg">{q.name ?? q.key}</p>
            <p className="text-sm text-danger-fg">
              {t('flow.retiredInputRunHint')}
            </p>
          </div>
        )
      }

      const props = {
        key: idx,
        label: q.name ?? q.key,
        name: idx,
      }

      const BeginQueryTypeWidgetMap: Record<string, ReactNode> = {
        [BeginQueryType.Line]: (
          <FormField
            key={idx}
            control={form.control}
            name={props.name}
            render={({ field }) => (
              <FormItem className="flex-1">
                <FormLabel>{props.label}</FormLabel>
                <FormControl>
                  <Input {...field} value={(field.value as string) || ''} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ),
        [BeginQueryType.Paragraph]: (
          <FormField
            key={idx}
            control={form.control}
            name={props.name}
            render={({ field }) => (
              <FormItem className="flex-1">
                <FormLabel>{props.label}</FormLabel>
                <FormControl>
                  <Textarea
                    rows={3}
                    {...field}
                    value={(field.value as string) || ''}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ),
        [BeginQueryType.Options]: (
          <FormField
            key={idx}
            control={form.control}
            name={props.name}
            render={({ field }) => (
              <FormItem className="flex-1">
                <FormLabel>{props.label}</FormLabel>
                <FormControl>
                  <SelectWithSearch
                    allowClear
                    value={typeof field.value === 'string' ? field.value : ''}
                    onChange={field.onChange}
                    ariaLabel={props.label}
                    placeholder={t('common.select', '请选择')}
                    options={(q.options || []).map((option) => ({
                      label: String(option),
                      value: String(option),
                    }))}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ),
        [BeginQueryType.Integer]: (
          <FormField
            key={idx}
            control={form.control}
            name={props.name}
            render={({ field }) => (
              <FormItem className="flex-1">
                <FormLabel>{props.label}</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    step={q.type === BeginQueryType.Integer ? 1 : 'any'}
                    {...field}
                    value={(field.value as number) || 0}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ),
        [BeginQueryType.Boolean]: (
          <FormField
            key={idx}
            control={form.control}
            name={props.name}
            render={({ field }) => (
              <FormItem className="flex-1">
                <FormLabel>{props.label}</FormLabel>
                <FormControl>
                  <Switch
                    checked={(field.value as boolean) || false}
                    onCheckedChange={field.onChange}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ),
        [BeginQueryType.File]: (
          <FormField
            key={idx}
            control={form.control}
            name={props.name}
            render={({ field }) => (
              <FormItem className="w-full">
                <FormLabel>{props.label}</FormLabel>
                <FormControl>
                  <FileUploadDirectUpload
                    canvasId={canvasId}
                    value={field.value}
                    onChange={field.onChange}
                    multiple
                    maxFiles={5}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ),
      }

      return (
        BeginQueryTypeWidgetMap[inputWidgetType(q.type)] ??
        BeginQueryTypeWidgetMap[BeginQueryType.Paragraph]
      )
    },
    [canvasId, form, t],
  )

  const onSubmit = useCallback(
    (values: Record<string, unknown>) => {
      if (hasRetiredInput) {
        return
      }
      const nextValues = Object.entries(values).map(([key, value]) => {
        const item = parameters[Number(key)]
        if (item.type === BeginQueryType.Options) {
          return { ...item, value: resolveOptionValue(item, value) }
        }

        return { ...item, value }
      })

      ok(nextValues)
    },
    [hasRetiredInput, ok, parameters],
  )

  return (
    <section className={className}>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <section
            className={cn(
              'space-y-space-base overflow-auto px-space-sm pb-space-base',
              maxHeight,
            )}
          >
            {parameters.map((x, idx) => (
              <div key={idx}>{renderWidget(x, idx.toString())}</div>
            ))}
          </section>
          <div className="px-space-sm">
            <Button
              type="submit"
              disabled={loading || submitButtonDisabled || hasRetiredInput}
              className="mt-space-xs w-full"
            >
              {loading
                ? t('common.loading', '加载中...')
                : btnText ||
                  t(
                    isNext ? 'common.next' : 'flow.run',
                    isNext ? '下一步' : '运行',
                  )}
            </Button>
          </div>
        </form>
      </Form>
    </section>
  )
}

export default DebugContent
