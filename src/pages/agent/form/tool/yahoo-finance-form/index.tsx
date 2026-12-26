import { useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form'
import { Switch } from '@/components/ui/switch'
import { initialYahooFinanceValues } from '../../../constant'
import type { INextOperatorForm } from '../../../types'
import { ToolConfigForm } from '../tool-config-form'

export const yahooFinanceSchema = z.object({
  info: z.boolean().optional(),
  history: z.boolean().optional(),
  count: z.boolean().optional(),
  financials: z.boolean().optional(),
  income_stmt: z.boolean().optional(),
  balance_sheet: z.boolean().optional(),
  cash_flow_statement: z.boolean().optional(),
  news: z.boolean().optional(),
})

export function YahooFinanceFields() {
  const { t } = useTranslation()
  const { control } = useFormContext<z.infer<typeof yahooFinanceSchema>>()
  const labels = {
    info: t('flow.info'),
    history: t('flow.history'),
    count: t('flow.shareCount'),
    financials: t('flow.financials'),
    income_stmt: t('flow.incomeStatement'),
    balance_sheet: t('flow.balanceSheet'),
    cash_flow_statement: t('flow.cashFlowStatement'),
    news: t('flow.news'),
  }

  return yahooFinanceSchema.keyof().options.map((name) => (
    <FormField
      key={name}
      control={control}
      name={name}
      defaultValue={initialYahooFinanceValues[name]}
      render={({ field }) => (
        <FormItem className="flex items-center justify-between">
          <FormLabel>{labels[name]}</FormLabel>
          <FormControl>
            <Switch
              checked={field.value ?? initialYahooFinanceValues[name]}
              onCheckedChange={field.onChange}
            />
          </FormControl>
        </FormItem>
      )}
    />
  ))
}

export default function YahooFinanceToolForm({ node }: INextOperatorForm) {
  return (
    <ToolConfigForm node={node} schema={yahooFinanceSchema}>
      <YahooFinanceFields />
    </ToolConfigForm>
  )
}
