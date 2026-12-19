import { useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export function ThinkingField() {
  const { t } = useTranslation()
  const form = useFormContext()
  return (
    <FormField
      control={form.control}
      name="thinking"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t('agent.thinkingPolicy.label')}</FormLabel>
          <Select
            value={field.value || 'default'}
            onValueChange={field.onChange}
          >
            <FormControl>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {(['default', 'enabled', 'disabled'] as const).map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`agent.thinkingPolicy.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormDescription>
            {t('agent.thinkingPolicy.description')}
          </FormDescription>
        </FormItem>
      )}
    />
  )
}
