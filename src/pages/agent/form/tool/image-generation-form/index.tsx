import { ParameterField } from '@/components/image-editor/parameter-field'
import { ModelSelect } from '@/components/models/model-select'
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  useFetchMyLLMs,
  useLLMGroupedOptionsByTypes,
} from '@/hooks/use-llm-request'
import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import type { INextOperatorForm } from '../../../types'
import { ToolConfigForm } from '../tool-config-form'

// The parameter fields come from the selected model: the server lists which
// parameters its driver takes, so a new model or provider needs no change here.
const schema = z.object({
  llm_id: z.string().optional(),
  params: z.record(z.string(), z.unknown()).optional(),
})

const MODEL_TYPES = ['image_generation' as const]

function useImageGenerationSpec(modelId: unknown) {
  const { myLLMs } = useFetchMyLLMs()
  if (typeof modelId !== 'string' || !modelId) return undefined
  for (const [provider, { llm }] of Object.entries(myLLMs))
    for (const model of llm)
      if (
        model.type === 'image_generation' &&
        model.reference === modelId &&
        model.image_generation
      )
        return { provider, ...model.image_generation }
  return undefined
}

function ImageModelField() {
  const { t } = useTranslation()
  const form = useFormContext()
  const { options, knownOptions, isLoading, isError, refetch } =
    useLLMGroupedOptionsByTypes(MODEL_TYPES)

  return (
    <FormField
      control={form.control}
      name="llm_id"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t('flow.imageGenerationModel')}</FormLabel>
          <FormControl>
            <ModelSelect
              options={options}
              knownOptions={knownOptions}
              loading={isLoading}
              error={isError}
              onRetry={refetch}
              value={field.value ?? ''}
              onChange={field.onChange}
              placeholder={t('flow.selectModel')}
              emptyText={
                isLoading ? t('common.loading') : t('flow.noImageModels')
              }
              allowClear
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function ParameterFields() {
  const form = useFormContext()
  const modelId = useWatch({ control: form.control, name: 'llm_id' })
  const params = useWatch({ control: form.control, name: 'params' })
  const spec = useImageGenerationSpec(modelId)
  if (!spec) return null
  // A switch that turns the tool into another kind of call leaves nothing
  // for the chat model to decide.
  const decided = spec.per_request_unless?.some(
    (name) => params?.[name] === true,
  )

  return Object.entries(spec.parameters).map(([name, parameter]) => (
    <ParameterField
      key={name}
      provider={spec.provider}
      path={`params.${name}`}
      name={name}
      parameter={parameter}
      perRequest={!decided && spec.per_request.includes(name)}
    />
  ))
}

function ImageGenerationToolForm({ node }: INextOperatorForm) {
  return (
    <ToolConfigForm node={node} schema={schema}>
      <ImageModelField />
      <ParameterFields />
    </ToolConfigForm>
  )
}

export default ImageGenerationToolForm
