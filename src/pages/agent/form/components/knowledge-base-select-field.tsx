import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { KnowledgeBaseSelector } from '@/components/knowledge/KnowledgeBaseSelector'
import { useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

interface KnowledgeBaseSelectFieldProps {
  name?: string
  label?: string
  placeholder?: string
}

export function KnowledgeBaseSelectField({
  name = 'dataset_ids',
  label,
  placeholder,
}: KnowledgeBaseSelectFieldProps) {
  const { t } = useTranslation()
  const form = useFormContext()

  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>
            {label || t('flow.knowledgeBases', 'Knowledge Bases')}
          </FormLabel>
          <FormControl>
            <KnowledgeBaseSelector
              knowledgeBases={[]}
              showLabel={false}
              selectedIds={field.value ?? []}
              onChange={field.onChange}
              placeholder={
                placeholder ||
                t('flow.selectKnowledgeBases', 'Select knowledge bases')
              }
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
