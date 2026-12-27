import { useTranslation } from 'react-i18next'
import { useFormContext } from 'react-hook-form'
import { ModelSelect } from '@/components/models/model-select'
import type { ModelOption } from '@/components/models/model-select-options'
import type { SelectOptionGroup } from '@/components/ui/select-with-search'
import { FormField } from '@/components/ui/form'
import { StackedField } from './stacked-field'

interface EmbeddingModelFormFieldProps {
  name?: string
  options: SelectOptionGroup[]
  knownOptions?: ModelOption[]
  error?: unknown
  onRetry?: () => unknown
  loading?: boolean
  disabled?: boolean
}

export function EmbeddingModelFormField({
  name = 'embd_id',
  options,
  knownOptions,
  error,
  onRetry,
  loading = false,
  disabled = false,
}: EmbeddingModelFormFieldProps) {
  const { t } = useTranslation()
  const form = useFormContext()

  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <StackedField
          required
          label={t('knowledge.settings.fields.embeddingModel')}
          hint={t('knowledge.settings.fields.embeddingModelHint')}
          details={t('knowledge.settings.fields.embeddingModelTooltip')}
        >
          <ModelSelect
            value={field.value}
            onChange={field.onChange}
            options={options}
            knownOptions={knownOptions}
            loading={loading}
            error={error}
            onRetry={onRetry}
            placeholder={
              loading
                ? t('knowledge.settings.fields.loading')
                : t('knowledge.settings.fields.embeddingModelPlaceholder')
            }
            disabled={disabled || loading}
          />
        </StackedField>
      )}
    />
  )
}
