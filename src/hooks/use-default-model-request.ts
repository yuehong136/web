import { useMemo } from 'react'
import { APIError } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'
import { modelIdSchema, type ModelType } from '@/api/llm-provider-types'
import type { TenantModelSettings } from '@/api/auth'
import { useFetchTenantInfo } from '@/hooks/use-team-request'
import { useModelProviderMutation } from '@/hooks/use-model-provider-mutation'
import { useModelDefaultSelections } from '@/hooks/use-model-provider-request'

export const modelDefaultFields = {
  llm_id: 'chat',
  embd_id: 'embedding',
  img2txt_id: 'image2text',
  asr_id: 'speech2text',
  rerank_id: 'rerank',
  tts_id: 'tts',
  ocr_id: 'ocr',
} as const satisfies Record<string, ModelType>
export function useDefaultModelRequest() {
  const tenant = useFetchTenantInfo()
  const defaults = useModelDefaultSelections()
  const mutation = useModelProviderMutation()
  const builtin = defaults.data?.builtin_models?.[0]
  const dictionary = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(modelDefaultFields).map(([field, type]) => {
          const current = defaults.data?.models.find(
            (row) => row.model_type === type,
          )
          if (
            builtin &&
            type === 'embedding' &&
            current?.enable &&
            current.model_id === '' &&
            current.model_provider === builtin.model_provider &&
            current.model_instance === builtin.model_instance &&
            current.model_name === builtin.model_name
          ) {
            return [field, builtin.model_name + '@Builtin']
          }
          return [field, current?.model_id ?? '']
        }),
      ),
    [defaults.data, builtin],
  )
  const tenantInfo = useMemo(
    () =>
      tenant.tenantInfo && defaults.data
        ? { ...tenant.tenantInfo, ...dictionary }
        : null,
    [tenant.tenantInfo, defaults.data, dictionary],
  )
  const mutateAsync = async (values: TenantModelSettings) =>
    mutation.mutateAsync(async (isCurrent) => {
      for (const [field, type] of Object.entries(modelDefaultFields)) {
        const value = values[field as keyof TenantModelSettings]
        if (value === undefined || value === dictionary[field]) continue
        if (!isCurrent())
          throw new DOMException('Request superseded', 'AbortError')
        if (
          type === 'embedding' &&
          builtin &&
          value === builtin.model_name + '@Builtin'
        ) {
          await modelProvidersAPI.setBuiltinEmbedding(builtin.model_name)
          continue
        }
        if (
          typeof value !== 'string' ||
          (value !== '' && !modelIdSchema.safeParse(value).success)
        )
          throw new APIError(
            422,
            'INVALID_MODEL_ID',
            'Select a configured model',
          )
        await modelProvidersAPI.setDefault(type, value)
      }
    })
  return {
    tenantInfo,
    defaultModels: defaults.data?.models ?? [],
    builtinEmbedding: builtin?.model_name,
    isError: tenant.isError || defaults.isError,
    isLoading: tenant.isLoading || defaults.isPending,
    refetch: () => Promise.all([tenant.refetch(), defaults.refetch()]),
    update: { isPending: mutation.isPending, mutateAsync },
  }
}
