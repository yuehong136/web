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

// What a parameter does, in the reader's language where this app knows the
// parameter: first as the selected model's provider means it (its own sizes
// and limits), then as any provider does, else as the model's driver puts it.
function useParameterTip(provider: string) {
  const { t } = useTranslation()
  return (name: string, parameter: ImageParameter) =>
    t(
      [
        `flow.imageGenerationParamTips.${provider}.${name}`,
        `flow.imageGenerationParamTips.${name}`,
      ],
      parameter.description ?? '',
    )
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

// A switch has three positions: on, off, and unset, which leaves the choice
// to the model's own default.
const SWITCH = { true: true, false: false } as const

function ParameterGroup({
  provider,
  path,
  name,
  parameter,
}: {
  provider: string
  path: string
  name: string
  parameter: ImageParameter
}) {
  const { t } = useTranslation()
  const tip = useParameterTip(provider)

  return (
    <fieldset className="space-y-space-sm rounded-radius-md border border-line p-space-sm">
      <legend
        className="px-space-2xs text-sm text-fg-muted"
        title={tip(name, parameter)}
      >
        {t(`flow.imageGenerationParams.${name}`, name)}
      </legend>
      {Object.entries(parameter.properties ?? {}).map(([member, schema]) => (
        <ParameterField
          key={member}
          provider={provider}
          path={`${path}.${member}`}
          name={member}
          parameter={schema}
          perRequest={false}
        />
      ))}
    </fieldset>
  )
}

function ParameterField({
  provider,
  path,
  name,
  parameter,
  perRequest,
}: {
  provider: string
  path: string
  name: string
  parameter: ImageParameter
  perRequest: boolean
}) {
  const { t } = useTranslation()
  const tip = useParameterTip(provider)
  const form = useFormContext()
  const suggestionsId = useId()
  const numeric = parameter.type === 'integer' || parameter.type === 'number'
  const unset = t('flow.imageGenerationUnset')

  if (parameter.type === 'object' && parameter.properties)
    return (
      <ParameterGroup
        provider={provider}
        path={path}
        name={name}
        parameter={parameter}
      />
    )

  return (
    <FormField
      control={form.control}
      name={path}
      render={({ field }) => (
        <FormItem>
          <FormLabel tooltip={tip(name, parameter) || undefined}>
            {t(`flow.imageGenerationParams.${name}`, name)}
          </FormLabel>
          <FormControl>
            {parameter.type === 'boolean' ? (
              <SelectWithSearch
                value={typeof field.value === 'boolean' ? `${field.value}` : ''}
                onChange={(value) =>
                  field.onChange(
                    value in SWITCH ? SWITCH[value as keyof typeof SWITCH] : '',
                  )
                }
                options={[
                  { label: t('flow.imageGenerationOn'), value: 'true' },
                  { label: t('flow.imageGenerationOff'), value: 'false' },
                ]}
                placeholder={unset}
                allowClear
              />
            ) : parameter.enum ? (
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
                maxLength={parameter.maxLength}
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
