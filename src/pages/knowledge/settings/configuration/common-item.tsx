import { useTranslation } from 'react-i18next'
import { useFormContext } from 'react-hook-form'
import { useFetchMyLLMs } from '@/hooks/use-llm-request'
import { ModelSelect } from '@/components/models/model-select'
import { modelOptions } from '@/components/models/model-select-options'
import { StackedField } from '@/components/forms/stacked-field'
import { FormField } from '@/components/ui/form'

/** RAGFlow's LLMModelItem, adapted to the existing Web model inventory. */
export function LLMModelItem({
  name = 'parser_config.llm_id',
  documentScope = false,
}: {
  name?: string
  documentScope?: boolean
}) {
  const { t } = useTranslation()
  const form = useFormContext()
  const { myLLMs, isLoading, error, refetch } = useFetchMyLLMs()
  const models = modelOptions(myLLMs, ['chat', 'image2text'])
  const copy = `knowledge.settings.fields.${
    documentScope ? 'documentParserModel' : 'globalIndexModel'
  }`
  const label = t(copy)

  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <StackedField
          label={label}
          hint={t(`${copy}Hint`)}
          details={
            <>
              <p>{t(`${copy}Tip`)}</p>
              <p>{t('knowledge.settings.fields.parserModelSavedTip')}</p>
            </>
          }
        >
          <ModelSelect
            ref={field.ref}
            ariaLabel={label}
            value={typeof field.value === 'string' ? field.value : ''}
            onChange={field.onChange}
            {...models}
            loading={isLoading}
            error={error}
            onRetry={refetch}
            placeholder={t('knowledge.settings.fields.parserModelDefault')}
          />
        </StackedField>
      )}
    />
  )
}
