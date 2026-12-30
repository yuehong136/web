import { MISTRAL_OCR_MODEL } from './mistral-ocr-config'
import { modelProvidersAPI } from '@/api/llm-providers'
import type {
  InstanceInput,
  InstanceModelInput,
  ConnectionCandidate,
} from '@/api/llm-provider-types'
import { modelTypesSchema, soMarkOptionsSchema } from '@/api/llm-provider-types'

// Only provider protocols supported by the discovery endpoint use this form.
export const supportsModelDiscovery = (provider: string) =>
  [
    'Ollama',
    'Gemini',
    'Fish Audio',
    'Jina',
    'Tongyi-Qianwen',
    'MinerU',
    'aimlapi.com',
    'GreenPT',
    'NVIDIA',
    'OpenRouter',
    'HuggingFace',
    'OpenAI-API-Compatible',
    'New API',
    'FunASR',
    'RAGcon',
    'VLLM',
    'LM-Studio',
    'Xinference',
    'LocalAI',
    'BaiduYiyan',
    'VolcEngine',
  ].includes(provider)

export function discoveryRequirements(
  provider: string,
  url: string,
  key: string,
) {
  const gateway = provider === 'New API'
  const aimlapi = provider === 'aimlapi.com'
  const hostedNvidia =
    provider === 'NVIDIA' &&
    (!url.trim() ||
      !URL.canParse(url) ||
      new URL(url).hostname === 'integrate.api.nvidia.com')
  const requiresKey =
    gateway ||
    hostedNvidia ||
    aimlapi ||
    provider === 'Tongyi-Qianwen' ||
    provider === 'Gemini' ||
    provider === 'GreenPT' ||
    provider === 'RAGcon' ||
    provider === 'VolcEngine'
  const optionalKeyEndpoint = [
    'Ollama',
    'FunASR',
    'LocalAI',
    'LM-Studio',
    'Xinference',
    'VLLM',
  ].includes(provider)
  const requiresUrl =
    optionalKeyEndpoint ||
    provider === 'HuggingFace' ||
    gateway ||
    provider === 'RAGcon' ||
    provider === 'OpenAI-API-Compatible'
  const ready = (!requiresKey || !!key.trim()) && (!requiresUrl || !!url.trim())
  // Public catalogs can still be discovered without the credential required for an actual probe.
  const canVerify =
    ready && (!!key.trim() || optionalKeyEndpoint || provider === 'MinerU')
  return { gateway, aimlapi, requiresKey, requiresUrl, ready, canVerify }
}

/** Presentation metadata must never leak into model registration payloads. */
export function discoveredModelRegistration(
  model: InstanceModelInput,
): InstanceModelInput {
  return {
    model_name: model.model_name,
    model_types: [...model.model_types],
    max_tokens: model.max_tokens,
    is_tools: model.is_tools,
    ...(model.extra ? { extra: soMarkOptionsSchema.parse(model.extra) } : {}),
  }
}

export const stepFunEndpoints: Readonly<Record<string, string>> = {
  china: 'https://api.stepfun.com/v1',
  default: 'https://api.stepfun.ai/v1',
  plan: 'https://api.stepfun.com/step_plan/v1',
}

// China and the subscription share a host. A private gateway may have its own path.
export function stepFunEndpointError(baseUrl: string, region: string) {
  const selected = region || 'china'
  if (!Object.hasOwn(stepFunEndpoints, selected)) return 'invalid-region'
  if (!baseUrl) return undefined
  let url: URL
  try {
    url = new URL(baseUrl)
  } catch {
    return 'invalid-base-url'
  }
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    baseUrl.includes('?') ||
    baseUrl.includes('#')
  )
    return 'invalid-base-url'
  const host = url.hostname.replace(/\.$/, '')
  if (
    Object.values(stepFunEndpoints).some(
      (target) => new URL(target).hostname === host,
    ) &&
    url.href.replace(/\/+$/, '') !== stepFunEndpoints[selected]
  )
    return 'region-url-conflict'
  return undefined
}

/** Only exact official endpoints imply a target. Custom endpoints keep the explicit choice. */
export function resolveInstanceRegion(
  provider: string,
  baseUrl: string,
  region: string,
): string {
  if (provider === 'StepFun') {
    const error = stepFunEndpointError(baseUrl, region)
    if (error) throw Error(error)
    return region || 'china'
  }
  if (provider === 'Tongyi-Qianwen') {
    if (!['', 'default', 'cn', 'intl'].includes(region))
      throw Error('invalid-region')
    return region === 'intl' ? 'intl' : 'cn'
  }
  if (provider !== 'SILICONFLOW') return region
  if (!['', 'default', 'cn', 'intl'].includes(region))
    throw Error('invalid-region')
  let official: 'cn' | 'intl' | undefined
  if (baseUrl) {
    let url: URL
    try {
      url = new URL(baseUrl)
    } catch {
      throw Error('invalid-base-url')
    }
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password
    )
      throw Error('invalid-base-url')
    if (url.hostname === 'api.siliconflow.com') official = 'intl'
    if (url.hostname === 'api.siliconflow.cn') official = 'cn'
  }
  const explicit = region ? (region === 'intl' ? 'intl' : 'cn') : undefined
  if (official && explicit && official !== explicit)
    throw Error('region-url-conflict')
  return explicit ?? official ?? 'cn'
}

/** Keep complete provider credential envelopes isolated to the selected instance. */
export function buildConnectionCandidate(
  provider: string,
  key: string,
  baseUrl: string | undefined,
  fields: Record<string, unknown>,
  region: string,
): ConnectionCandidate {
  const credential = fields.api_key ?? key
  if (
    (provider === 'SILICONFLOW' || provider === 'SoMark') &&
    (typeof credential !== 'string' || credential.trim().startsWith('{'))
  )
    throw Error('raw-credential-required')
  const endpoint = (
    baseUrl ?? (typeof fields.base_url === 'string' ? fields.base_url : '')
  ).trim()
  const resolvedRegion =
    provider === 'Google Cloud' && typeof fields.google_region === 'string'
      ? fields.google_region
      : resolveInstanceRegion(provider, endpoint, region)
  let envelope: Record<string, unknown> = {}
  if (
    typeof credential === 'object' &&
    credential !== null &&
    !Array.isArray(credential)
  )
    envelope = { ...credential }
  else if (
    typeof credential === 'string' &&
    credential.trim().startsWith('{')
  ) {
    const decoded: unknown = JSON.parse(credential)
    if (typeof decoded !== 'object' || !decoded || Array.isArray(decoded))
      throw new Error('invalid-credential-envelope')
    envelope = { ...decoded }
  } else if (credential !== undefined && credential !== '')
    envelope.api_key = credential
  const reserved = new Set([
    'llm_factory',
    'llm_name',
    'model_name',
    'model_type',
    'mdl_type',
    'max_tokens',
    'is_tools',
    // Do not forward stale address metadata as a provider credential.
    'api_base',
    'base_url',
    'api_key',
    'region',
    'source_fid',
    'verify',
    'extra',
  ])
  for (const [field, value] of Object.entries(fields))
    if (!reserved.has(field) && value !== undefined) envelope[field] = value
  const modelName = fields.llm_name ?? fields.model_name
  const modelTypes = modelTypesSchema.parse(
    Array.isArray(fields.model_type)
      ? fields.model_type
      : String(fields.mdl_type ?? fields.model_type ?? 'chat').split(','),
  )
  const maxTokens = fields.max_tokens ?? 0
  if (
    typeof maxTokens !== 'number' ||
    !Number.isSafeInteger(maxTokens) ||
    maxTokens < 0
  )
    throw new Error('invalid-max-tokens')
  return {
    api_key:
      Object.keys(envelope).length === 1 && typeof envelope.api_key === 'string'
        ? envelope.api_key
        : Object.keys(envelope).length
          ? JSON.stringify(envelope)
          : '',
    base_url: endpoint,
    region: resolvedRegion,
    ...(provider === 'Mistral OCR'
      ? { model_ids: [MISTRAL_OCR_MODEL] }
      : typeof modelName === 'string' && modelName.trim()
        ? {
            model_ids: [],
            custom_model: {
              model_name: modelName.trim(),
              model_types: [...new Set(modelTypes)],
              max_tokens: maxTokens,
              is_tools: fields.is_tools === true,
              ...(provider === 'SoMark'
                ? { extra: soMarkOptionsSchema.parse(fields.extra ?? {}) }
                : {}),
            },
          }
        : {}),
  }
}

export function buildInstancePayload(
  provider: string,
  name: string,
  key: string,
  baseUrl: string | undefined,
  fields: Record<string, unknown>,
  region: string,
): { instance: InstanceInput } {
  if (!name.trim()) throw new Error('instance-name-required')
  return {
    instance: {
      instance_name: name.trim(),
      ...buildConnectionCandidate(provider, key, baseUrl, fields, region),
    },
  }
}

export async function saveProviderInstance({
  provider,
  payload,
  isCurrent,
  api = modelProvidersAPI,
}: {
  provider: string
  payload: ReturnType<typeof buildInstancePayload>
  isCurrent: () => boolean
  api?: Pick<typeof modelProvidersAPI, 'createInstance'>
}) {
  const current = () => {
    if (!isCurrent()) throw new DOMException('Request superseded', 'AbortError')
  }
  current()
  const created = await api.createInstance(provider, payload.instance)
  current()
  return created
}
