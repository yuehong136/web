import type { ReactNode } from 'react'
import type {
  AddLlmParams,
  ModelVerifyResult,
  MyLLMModel,
} from '@/stores/model'

import type { ProviderDraft } from './provider-form-schema'

export interface ApiKeyModalProps {
  staged?: ProviderDraft
  stageOnly?: boolean
  onStage?: (
    draft: ProviderDraft,
    key: string,
    baseUrl?: string,
    fields?: Record<string, unknown>,
  ) => void
  children?:
    ReactNode | ((invalidateTarget: () => void, baseUrl: string) => ReactNode)
  isOpen: boolean
  onClose: () => void
  providerName: string
  isLocal?: boolean
  initialValues?: MyLLMModel
  defaultUrl?: string
  /** A key the user already pasted elsewhere (provider catalog). */
  initialKey?: string
  onSave: (
    apiKey: string,
    baseUrl?: string,
    additionalParams?: Record<string, unknown>,
  ) => Promise<void | ModelVerifyResult>
  onVerify?: (
    apiKey: string,
    baseUrl?: string,
    additionalParams?: Record<string, unknown>,
  ) => Promise<void | ModelVerifyResult>
}

interface LocalModelParams {
  providerName: string
  modelName: string
  modelType: string | string[]
  vision: boolean
  apiKey: string
  baseUrl: string
  maxTokens: number
  isTools: boolean
  includeTools: boolean
}

export const getEditableModelName = (
  name: string,
  providerName: string,
): string => {
  const suffix = (
    {
      LocalAI: '___LocalAI',
      HuggingFace: '___HuggingFace',
      'OpenAI-API-Compatible': '___OpenAI-API',
      VLLM: '___VLLM',
    } as Record<string, string>
  )[providerName]
  return suffix && name.endsWith(suffix) ? name.slice(0, -suffix.length) : name
}

/** Vision augments chat; repeated capabilities remain one registration. */
export function buildModelTypesWithVision(
  modelType: string | string[],
  vision = false,
): string[] {
  const types = [
    ...new Set(
      (Array.isArray(modelType) ? modelType : modelType.split(','))
        .map((type) => type.trim())
        .filter(Boolean),
    ),
  ]
  if (vision && types.includes('chat') && !types.includes('image2text'))
    types.push('image2text')
  return types
}

export const buildLocalModelParams = (
  values: LocalModelParams,
): AddLlmParams => {
  const modelTypes = buildModelTypesWithVision(values.modelType, values.vision)
  return {
    llm_factory: values.providerName,
    llm_name: values.modelName.trim(),
    mdl_type: modelTypes.join(','),
    base_url: values.baseUrl.trim(),
    max_tokens: values.maxTokens,
    ...(values.apiKey.trim() ? { api_key: values.apiKey.trim() } : {}),
    ...((modelTypes.includes('chat') || modelTypes.includes('image2text')) &&
    values.includeTools
      ? { is_tools: values.isTools }
      : {}),
  }
}

interface OpenDataLoaderParamsInput {
  modelName: string
  apiServer: string
  apiKey: string
  timeout: number
}

type OpenDataLoaderParamsResult =
  { ok: true; params: Record<string, unknown> } | { ok: false; error: string }

export const getDefaultModelType = (providerName: string): string => {
  if (providerName === 'Fish Audio') return 'tts'
  if (providerName === 'Tencent Cloud' || providerName === 'FunASR')
    return 'speech2text'
  if (providerName === 'Azure-OpenAI') return 'embedding'
  if (
    ['MinerU', 'Mistral OCR', 'PaddleOCR', 'SoMark', 'OpenDataLoader'].includes(
      providerName,
    )
  ) {
    return 'ocr'
  }
  return 'chat'
}

export const normalizeVerifyResult = (result: unknown): ModelVerifyResult => {
  if (result && typeof result === 'object') {
    const value = result as {
      isValid?: boolean | null
      success?: boolean
      logs?: string
      message?: string
    }
    if (typeof value.isValid === 'boolean' || value.isValid === null) {
      return {
        isValid: value.isValid,
        logs: value.logs || value.message || '',
      }
    }
    if (typeof value.success === 'boolean') {
      return {
        isValid: value.success,
        logs: value.message || value.logs || '',
      }
    }
  }
  return {
    isValid: false,
    logs: '验证失败，未返回可识别的验证结果',
  }
}

export const buildOpenDataLoaderParams = ({
  modelName,
  apiServer,
  apiKey,
  timeout,
}: OpenDataLoaderParamsInput): OpenDataLoaderParamsResult => {
  const normalizedModelName = modelName.trim()
  if (!normalizedModelName) return { ok: false, error: '请输入模型名称' }

  const normalizedApiServer = apiServer.trim()
  if (!normalizedApiServer) {
    return { ok: false, error: '请输入 OpenDataLoader API Server' }
  }

  const config: Record<string, string> = {
    opendataloader_apiserver: normalizedApiServer,
    opendataloader_timeout: String(timeout || 600),
  }
  if (apiKey.trim()) config.opendataloader_api_key = apiKey.trim()

  return {
    ok: true,
    params: {
      llm_name: normalizedModelName,
      mdl_type: 'ocr',
      max_tokens: 0,
      llm_factory: 'OpenDataLoader',
      api_key: config,
      base_url: '',
    },
  }
}
