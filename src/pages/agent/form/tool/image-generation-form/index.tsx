import type { ImageParameter } from '@/api/llm-provider-types'
import { ModelSelect } from '@/components/models/model-select'
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import {
  useFetchMyLLMs,
  useLLMGroupedOptionsByTypes,
} from '@/hooks/use-llm-request'
import { useId } from 'react'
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
  for (const provider of Object.values(myLLMs))
    for (const model of provider.llm)
      if (model.type === 'image_generation' && model.reference === modelId)
        return model.image_generation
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

function ParameterField({
  name,
  parameter,
  perRequest,
}: {
  name: string
  parameter: ImageParameter
  perRequest: boolean
}) {
  const { t } = useTranslation()
  const form = useFormContext()
  const suggestionsId = useId()
  const numeric = parameter.type === 'integer' || parameter.type === 'number'
  const unset = t('flow.imageGenerationUnset')

  return (
    <FormField
      control={form.control}
      name={`params.${name}`}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t(`flow.imageGenerationParams.${name}`, name)}</FormLabel>
          <FormControl>
            {parameter.enum ? (
              <SelectWithSearch
                value={typeof field.value === 'string' ? field.value : ''}
                onChange={field.onChange}
                options={parameter.enum.map((value) => ({
                  label: value,
                  value,
                }))}
                placeholder={unset}
                allowClear
              />
            ) : (
              <Input
                {...field}
                type={numeric ? 'number' : 'text'}
                min={parameter.minimum}
                max={parameter.maximum}
                step={parameter.type === 'integer' ? 1 : undefined}
                list={parameter.examples ? suggestionsId : undefined}
                value={field.value ?? ''}
                // An empty field is an unset parameter, never a zero.
                onChange={(event) =>
                  field.onChange(
                    numeric && event.target.value !== ''
                      ? Number(event.target.value)
                      : event.target.value,
                  )
                }
                placeholder={unset}
              />
            )}
          </FormControl>
          {parameter.examples && !parameter.enum ? (
            // The usual values, offered while any other value can be typed.
            <datalist id={suggestionsId}>
              {parameter.examples.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </datalist>
          ) : null}
          <FormDescription>
            {perRequest
              ? t('flow.imageGenerationPerRequestTip')
              : t('flow.imageGenerationDefaultTip')}
          </FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function ParameterFields() {
  const form = useFormContext()
  const modelId = useWatch({ control: form.control, name: 'llm_id' })
  const spec = useImageGenerationSpec(modelId)
  if (!spec) return null

  return Object.entries(spec.parameters).map(([name, parameter]) => (
    <ParameterField
      key={name}
      name={name}
      parameter={parameter}
      perRequest={spec.per_request.includes(name)}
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
