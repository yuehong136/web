import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { initialKeenableValues } from '../../constant/keenable'
import { useFormValues } from '../../hooks/use-form-values'
import { useWatchFormChange } from '../../hooks/use-watch-form-change'
import type { INextOperatorForm } from '../../types'
import {
  FormWrapper,
  Output,
  QueryVariable,
  transferOutputs,
} from '../components'
import { ToolConfigForm } from '../tool/tool-config-form'

const schema = z.object({
  mode: z.enum(['pro', 'realtime']),
  use_server_key: z.boolean(),
  top_n: z.number().int().positive(),
  site: z.string().optional(),
  query: z.string().optional(),
  outputs: z.record(z.string(), z.unknown()).optional(),
})

function SearchSettings() {
  const { t } = useTranslation()
  const form = useFormContext<z.infer<typeof schema>>()
  const keyed = useWatch({ control: form.control, name: 'use_server_key' })
  return (
    <>
      <FormField
        control={form.control}
        name="mode"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('flow.keenableMode')}</FormLabel>
            <Select
              value={
                field.value === 'realtime'
                  ? 'realtime'
                  : keyed
                    ? 'pro'
                    : 'public'
              }
              onValueChange={(choice) => {
                form.setValue('use_server_key', choice !== 'public', {
                  shouldDirty: true,
                })
                field.onChange(choice === 'realtime' ? 'realtime' : 'pro')
              }}
            >
              <FormControl>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value="public">
                  {t('flow.keenablePublic')}
                </SelectItem>
                <SelectItem value="pro">{t('flow.keenablePro')}</SelectItem>
                <SelectItem value="realtime">
                  {t('flow.keenableRealtime')}
                </SelectItem>
              </SelectContent>
            </Select>
            {keyed && (
              <FormDescription>{t('flow.keenableKeyHint')}</FormDescription>
            )}
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="site"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('flow.keenableSite')}</FormLabel>
            <FormControl>
              <Input
                {...field}
                value={field.value ?? ''}
                placeholder={t('flow.keenableSiteExample')}
                autoComplete="off"
              />
            </FormControl>
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="top_n"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('flow.keenableLimit')}</FormLabel>
            <FormControl>
              <Input
                {...field}
                type="number"
                min={1}
                step={1}
                onChange={(event) => {
                  const n = event.currentTarget.valueAsNumber
                  if (Number.isSafeInteger(n) && n > 0) field.onChange(n)
                }}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  )
}

export function KeenableForm({ node }: INextOperatorForm) {
  const values = useFormValues(initialKeenableValues, node)
  const form = useForm({ resolver: zodResolver(schema), defaultValues: values })
  useWatchFormChange(node?.id, form)
  return (
    <Form {...form}>
      <FormWrapper>
        <QueryVariable />
        <SearchSettings />
        <Output list={transferOutputs(initialKeenableValues.outputs)} />
      </FormWrapper>
    </Form>
  )
}

export function KeenableToolForm({ node }: INextOperatorForm) {
  return (
    <ToolConfigForm node={node} schema={schema}>
      <SearchSettings />
    </ToolConfigForm>
  )
}
