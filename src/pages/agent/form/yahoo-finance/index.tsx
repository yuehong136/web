import { Form } from '@/components/ui/form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { initialYahooFinanceValues } from '../../constant'
import {
  YahooFinanceFields,
  yahooFinanceSchema,
} from '../tool/yahoo-finance-form'
import { useFormValues } from '../../hooks/use-form-values'
import { useWatchFormChange } from '../../hooks/use-watch-form-change'
import type { INextOperatorForm } from '../../types'
import {
  FormWrapper,
  Output,
  QueryVariable,
  transferOutputs,
} from '../components'

const schema = yahooFinanceSchema.extend({
  stock_code: z.string().optional(),
  outputs: z.record(z.string(), z.any()).optional(),
})

export function YahooFinanceForm({ node }: INextOperatorForm) {
  const { t } = useTranslation()
  const values = useFormValues(initialYahooFinanceValues, node)

  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: values,
  })

  useWatchFormChange(node?.id, form)

  const outputs = form.getValues('outputs')

  return (
    <Form {...form}>
      <FormWrapper>
        <QueryVariable
          name="stock_code"
          label={t('flow.stockCode', 'Stock Code')}
        />

        <YahooFinanceFields />

        {outputs && <Output list={transferOutputs(outputs)} />}
      </FormWrapper>
    </Form>
  )
}
