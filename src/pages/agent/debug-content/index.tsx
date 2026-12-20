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
import {
  isRetiredWorkflowInputType,
  jsonInputText,
  parseJsonInput,
} from '../utils/workflow-input-types'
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
  const { t, i18n } = useTranslation()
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
        } else if (type === BeginQueryType.Object) {
          value = jsonInputText(cur.value) || (cur.optional ? '' : '{}')
          fieldSchema = z.string().transform((draft, ctx) => {
            const parsed = parseJsonInput(draft, cur.optional)
            if (parsed !== undefined) return parsed
            ctx.addIssue({
              code: 'custom',
              message: i18n.t('flow.jsonInputError'),
            })
            return z.NEVER
          })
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
  }, [parameters, prefillValues, i18n])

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

      const label = q.name ?? q.key
      const type = inputWidgetType(q.type)
      return (
        <FormField
          control={form.control}
          name={idx}
          render={({ field }) => {
            function widget() {
              const text = typeof field.value === 'string' ? field.value : ''
              switch (type) {
                case BeginQueryType.Line:
                  return <Input {...field} value={text} />
                case BeginQueryType.Options:
                  return (
                    <SelectWithSearch
                      allowClear
                      value={text}
                      onChange={field.onChange}
                      ariaLabel={label}
                      placeholder={t('common.select')}
                      options={(q.options || []).map((option) => ({
                        label: String(option),
                        value: String(option),
                      }))}
                    />
                  )
                case BeginQueryType.Integer:
                  return (
                    <Input
                      type="number"
                      step={q.type === BeginQueryType.Integer ? 1 : 'any'}
                      {...field}
                      value={(field.value as number) || 0}
                    />
                  )
                case BeginQueryType.Boolean:
                  return (
                    <Switch
                      checked={Boolean(field.value)}
                      onCheckedChange={field.onChange}
                    />
                  )
                case BeginQueryType.File:
                  return (
                    <FileUploadDirectUpload
                      canvasId={canvasId}
                      value={field.value}
                      onChange={field.onChange}
                      multiple
                      maxFiles={5}
                    />
                  )
                case BeginQueryType.Object:
                  return (
                    <Textarea
                      {...field}
                      rows={5}
                      value={text}
                      placeholder="{}"
                      className="font-mono"
                      spellCheck={false}
                    />
                  )
                default:
                  return <Textarea {...field} rows={3} value={text} />
              }
            }

            return (
              <FormItem
                className={type === BeginQueryType.File ? 'w-full' : 'flex-1'}
              >
                <FormLabel>{label}</FormLabel>
                <FormControl>{widget()}</FormControl>
                <FormMessage role="alert" />
              </FormItem>
            )
          }}
        />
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
