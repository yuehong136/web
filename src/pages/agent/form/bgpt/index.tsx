import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { initialBGPTValues } from '../../constant/tool-values'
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
  top_n: z.number().int().positive(),
  days_back: z.number().int().positive().nullish(),
  api_key: z.string().optional(),
  query: z.string().optional(),
  outputs: z.record(z.string(), z.unknown()).optional(),
})

function BGPTFields() {
  const { t } = useTranslation()
  const { control } = useFormContext<z.infer<typeof schema>>()
  return (
    <>
      {(['top_n', 'days_back'] as const).map((name) => (
        <FormField
          key={name}
          name={name}
          control={control}
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                {t(name === 'top_n' ? 'flow.topN' : 'flow.bgptDaysBack')}
              </FormLabel>
              <FormControl>
                <Input
                  {...field}
                  type="number"
                  min={1}
                  step={1}
                  placeholder={
                    name === 'days_back' ? t('flow.bgptAllDates') : undefined
                  }
                  value={
                    field.value ??
                    (name === 'top_n' ? initialBGPTValues.top_n : '')
                  }
                  onChange={(event) => {
                    const input = event.currentTarget
                    if (
                      name === 'days_back' &&
                      input.value === '' &&
                      !input.validity.badInput
                    )
                      field.onChange(null)
                    else if (
                      Number.isSafeInteger(input.valueAsNumber) &&
                      input.valueAsNumber > 0
                    )
                      field.onChange(input.valueAsNumber)
                  }}
                />
              </FormControl>
            </FormItem>
          )}
        />
      ))}
      <FormField
        name="api_key"
        control={control}
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('flow.bgptKey')}</FormLabel>
            <FormControl>
              <Input
                {...field}
                value={field.value ?? ''}
                type="password"
                autoComplete="off"
              />
            </FormControl>
            <FormDescription>{t('flow.bgptKeyHint')}</FormDescription>
          </FormItem>
        )}
      />
    </>
  )
}

export function BGPTForm({ node }: INextOperatorForm) {
  const values = useFormValues(initialBGPTValues, node)
  const form = useForm({ resolver: zodResolver(schema), defaultValues: values })
  useWatchFormChange(node?.id, form)
  return (
    <Form {...form}>
      <FormWrapper>
        <QueryVariable />
        <BGPTFields />
        <Output list={transferOutputs(initialBGPTValues.outputs)} />
      </FormWrapper>
    </Form>
  )
}

export function BGPTToolForm({ node }: INextOperatorForm) {
  const { t } = useTranslation()
  return (
    <ToolConfigForm node={node} schema={schema}>
      <p className="text-sm text-fg-muted">{t('flow.bGPTDescription')}</p>
      <BGPTFields />
    </ToolConfigForm>
  )
}
