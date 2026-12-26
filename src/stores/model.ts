import {
  modelIdSchema,
  type ImageGenerationSpec,
} from '@/api/llm-provider-types'

// LLM 模型相关的纯类型、常量与助手函数。
// 服务器态（my_llms / factories / CRUD）统一走 React Query，见 src/hooks/use-llm-request.ts。

// 根据您提供的数据结构定义类型
export interface MyLLMModel {
  id?: string | number
  reference?: string
  instance_name?: string
  model_types?: MyLLMModel['type'][]
  label?: string
  type:
    | 'chat'
    | 'embedding'
    | 'rerank'
    | 'image2text'
    | 'tts'
    | 'speech2text'
    | 'ocr'
    | 'image_generation'
    | 'video_generation'
  name: string
  used_token: number
  status?: '0' | '1'
  available?: boolean
  api_base?: string
  max_tokens?: number
  is_tools?: boolean
  /** The parameters an image generation model takes, when its driver says. */
  image_generation?: ImageGenerationSpec
}

export interface LLMModelAvailability {
  status?: string
  available?: boolean
}

export const isLLMModelEnabled = (
  model?: LLMModelAvailability | null,
): boolean => {
  if (!model) return false
  if (model.available === false) return false
  return model.status !== '0'
}

export interface MyLLMProvider {
  [providerName: string]: {
    tags: string
    llm: MyLLMModel[]
  }
}

export type LLMValueMode = 'name' | 'nameWithProvider'

export interface ParsedLLMValue {
  modelName: string
  providerName: string | null
}

export interface ResolvedLLMValue extends ParsedLLMValue {
  matched: boolean
  value: string
}

export const parseLLMValue = (
  value: string | null | undefined,
): ParsedLLMValue => {
  const trimmedValue = value?.trim() || ''
  if (!trimmedValue) {
    return {
      modelName: '',
      providerName: null,
    }
  }

  const separatorIndex = trimmedValue.lastIndexOf('@')
  if (separatorIndex === -1) {
    return {
      modelName: trimmedValue,
      providerName: null,
    }
  }

  return {
    modelName: trimmedValue.slice(0, separatorIndex),
    providerName: trimmedValue.slice(separatorIndex + 1) || null,
  }
}

// Older shared assets can address one connection among same-named provider models.
export const legacyInstanceAlias = (model: MyLLMModel, provider: string) =>
  model.instance_name
    ? `${model.name}@${model.instance_name}@${provider}`
    : undefined

/** Tenant model IDs identify new selections independently of names and instances. */
export const getLLMModelValue = (
  model: MyLLMModel,
  provider: string,
  mode: LLMValueMode = 'nameWithProvider',
) =>
  model.reference ??
  (model.id !== undefined
    ? String(model.id)
    : buildLLMValue(model.name, provider, mode))
export const getLLMModelLabel = (model: MyLLMModel) =>
  model.label ??
  (model.instance_name ? `${model.name} · ${model.instance_name}` : model.name)

export const buildLLMValue = (
  modelName: string,
  providerName: string,
  valueMode: LLMValueMode = 'nameWithProvider',
) => {
  return valueMode === 'nameWithProvider'
    ? `${modelName}@${providerName}`
    : modelName
}

export const resolveLLMValue = (
  providers: MyLLMProvider | null | undefined,
  value: string | null | undefined,
  enabledOnly = false,
): ResolvedLLMValue => {
  const { modelName, providerName } = parseLLMValue(value)
  if (!providers || !modelName) {
    return {
      modelName,
      providerName,
      matched: false,
      value: value?.trim() || '',
    }
  }

  const isModelId = modelIdSchema.safeParse(modelName).success && !providerName
  const matches = Object.entries(providers).flatMap(
    ([currentProviderName, provider]) =>
      provider.llm
        .filter((model) => {
          if (enabledOnly && !isLLMModelEnabled(model)) return false
          if (
            model.reference === value ||
            (model.id !== undefined && String(model.id) === value)
          )
            return true
          if (isModelId) return false
          if (
            value &&
            value.trim() === legacyInstanceAlias(model, currentProviderName)
          )
            return true
          return (
            (!providerName || currentProviderName === providerName) &&
            model.name === modelName
          )
        })
        .map((model) => ({ model, currentProviderName })),
  )
  const unique = [
    ...new Map(
      matches.map((match) => [
        getLLMModelValue(match.model, match.currentProviderName),
        match,
      ]),
    ).values(),
  ]
  if (unique.length === 1) {
    const { model, currentProviderName } = unique[0]
    return {
      modelName: model.name,
      providerName: currentProviderName,
      matched: true,
      value:
        model.reference && model.reference !== value
          ? value?.trim() || ''
          : getLLMModelValue(model, currentProviderName),
    }
  }

  return {
    modelName,
    providerName,
    matched: false,
    value: value?.trim() || '',
  }
}

export const qualifyLLMValueWithProvider = (
  providers: MyLLMProvider | null | undefined,
  value: string | null | undefined,
  enabledOnly = false,
) => {
  const resolvedValue = resolveLLMValue(providers, value, enabledOnly)
  return resolvedValue.providerName ? resolvedValue.value : value?.trim() || ''
}

export const hasEnabledModelName = (
  providers: MyLLMProvider | null | undefined,
  modelName: string | null | undefined,
): boolean => {
  return resolveLLMValue(providers, modelName, true).matched
}

export const findFirstEnabledModelByType = (
  providers: MyLLMProvider | null | undefined,
  type: MyLLMModel['type'],
  options?: {
    valueMode?: LLMValueMode
  },
): string | null => {
  if (!providers) return null

  const valueMode = options?.valueMode || 'name'

  for (const [providerName, provider] of Object.entries(providers)) {
    const model = provider.llm.find(
      (item) => item.type === type && !!item.name && isLLMModelEnabled(item),
    )
    if (model) return getLLMModelValue(model, providerName, valueMode)
  }

  return null
}

export const findProviderNameByModelName = (
  providers: MyLLMProvider | null | undefined,
  modelName: string | null | undefined,
  enabledOnly = false,
): string | null => {
  return resolveLLMValue(providers, modelName, enabledOnly).providerName
}

// 添加本地模型的参数
export interface AddLlmParams {
  llm_factory: string
  llm_name: string
  mdl_type: string
  api_base?: string
  api_key?: string | Record<string, any> // 支持字符串或对象（MinerU 等厂商需要传递配置对象）
  max_tokens?: number
  is_tools?: boolean
  // VolcEngine 特殊字段
  endpoint_id?: string
  ark_api_key?: string
  // Bedrock 特殊字段
  auth_mode?: 'access_key_secret' | 'iam_role' | 'assume_role'
  bedrock_ak?: string
  bedrock_sk?: string
  bedrock_region?: string
  aws_role_arn?: string
  verify?: boolean
  // 其他可扩展字段
  [key: string]: any
}

export interface ModelVerifyResult {
  isValid: boolean | null
  logs: string
}

export const LLMFactory = {
  TongYiQianWen: 'Tongyi-Qianwen',
  Moonshot: 'Moonshot',
  OpenAI: 'OpenAI',
  ZhipuAI: 'ZHIPU-AI',
  WenXinYiYan: '文心一言',
  Ollama: 'Ollama',
  Xinference: 'Xinference',
  ModelScope: 'ModelScope',
  DeepSeek: 'DeepSeek',
  VolcEngine: 'VolcEngine',
  BaiChuan: 'BaiChuan',
  Jina: 'Jina',
  MiniMax: 'MiniMax',
  Mistral: 'Mistral',
  AzureOpenAI: 'Azure-OpenAI',
  Bedrock: 'Bedrock',
  Gemini: 'Gemini',
  Groq: 'Groq',
  OpenRouter: 'OpenRouter',
  LocalAI: 'LocalAI',
  StepFun: 'StepFun',
  NVIDIA: 'NVIDIA',
  LMStudio: 'LM-Studio',
  OpenAiAPICompatible: 'OpenAI-API-Compatible',
  Cohere: 'Cohere',
  LeptonAI: 'LeptonAI',
  TogetherAI: 'TogetherAI',
  PerfXCloud: 'PerfXCloud',
  Upstage: 'Upstage',
  NovitaAI: 'NovitaAI',
  SILICONFLOW: 'SILICONFLOW',
  PPIO: 'PPIO',
  ZeroOneAI: '01.AI',
  Replicate: 'Replicate',
  TencentHunYuan: 'Tencent Hunyuan',
  XunFeiSpark: 'XunFei Spark',
  BaiduYiYan: 'BaiduYiyan',
  FishAudio: 'Fish Audio',
  TencentCloud: 'Tencent Cloud',
  Anthropic: 'Anthropic',
  VoyageAI: 'Voyage AI',
  GoogleCloud: 'Google Cloud',
  HuggingFace: 'HuggingFace',
  YouDao: 'Youdao',
  BAAI: 'BAAI',
  NomicAI: 'nomic-ai',
  JinaAI: 'jinaai',
  SentenceTransformers: 'sentence-transformers',
  GPUStack: 'GPUStack',
  FunASR: 'FunASR',
  VLLM: 'VLLM',
  GiteeAI: 'GiteeAI',
  // 新增厂商
  XAI: 'xAI',
  Ai302: '302.AI',
  DeepInfra: 'DeepInfra',
  Meituan: 'Meituan',
  Longcat: 'LongCat',
  DeerAPI: 'DeerAPI',
  Grok: 'Grok',
  CometAPI: 'CometAPI',
  JiekouAI: 'Jiekou.AI',
  TokenPony: 'TokenPony',
  Builtin: 'Builtin',
  MinerU: 'MinerU',
  PaddleOCR: 'PaddleOCR',
  OpenDataLoader: 'OpenDataLoader',
  N1n: 'n1n',
  Avian: 'Avian',
  RAGcon: 'RAGcon',
  Perplexity: 'Perplexity',
  MWS: 'MWS',
  MinerUNet: 'MinerU.Net',
  PaddleOCRNet: 'PaddleOCR.Net',
  SoMark: 'SoMark',
  Astraflow: 'Astraflow',
  AstraflowCN: 'Astraflow-CN',
  FastEmbed: 'FastEmbed',
  FuturMix: 'FuturMix',
  SiliconflowIntl: 'siliconflow_intl',
  Xiaomi: 'Xiaomi',
  HuaweiCloud: 'HuaweiCloud',
  OrcaRouter: 'OrcaRouter',
  Qiniu: 'Qiniu',
  TokenHub: 'TokenHub',
  NewAPI: 'New API',
  FunASR: 'FunASR',
  AIMLAPI: 'aimlapi.com',
  GreenPT: 'GreenPT',
} as const

// IconMap - 厂商对应的图标名；由 provider-logo-sources 解析为自有 SVG 或 @lobehub 标识
export const IconMap: Record<string, string> = {
  [LLMFactory.TongYiQianWen]: 'tongyi-qianwen',
  [LLMFactory.Moonshot]: 'moonshot',
  [LLMFactory.OpenAI]: 'openai',
  [LLMFactory.ZhipuAI]: 'zhipu',
  [LLMFactory.WenXinYiYan]: 'wenxin',
  [LLMFactory.Ollama]: 'ollama',
  [LLMFactory.Xinference]: 'xinference',
  [LLMFactory.ModelScope]: 'modelscope',
  [LLMFactory.DeepSeek]: 'deepseek',
  [LLMFactory.VolcEngine]: 'volcengine',
  [LLMFactory.BaiChuan]: 'baichuan',
  [LLMFactory.Jina]: 'jina',
  [LLMFactory.MiniMax]: 'MiniMax',
  [LLMFactory.Mistral]: 'mistral',
  [LLMFactory.AzureOpenAI]: 'azure',
  [LLMFactory.Bedrock]: 'bedrock',
  [LLMFactory.Gemini]: 'gemini',
  [LLMFactory.Groq]: 'groq-next',
  [LLMFactory.OpenRouter]: 'open-router',
  [LLMFactory.LocalAI]: 'local-ai',
  [LLMFactory.StepFun]: 'stepfun',
  [LLMFactory.NVIDIA]: 'nvidia',
  [LLMFactory.LMStudio]: 'lm-studio',
  [LLMFactory.OpenAiAPICompatible]: 'openai-api',
  [LLMFactory.Cohere]: 'cohere',
  [LLMFactory.LeptonAI]: 'lepton',
  [LLMFactory.TogetherAI]: 'together',
  [LLMFactory.PerfXCloud]: 'perfx-cloud',
  [LLMFactory.Upstage]: 'upstage',
  [LLMFactory.NovitaAI]: 'novita-ai',
  [LLMFactory.SILICONFLOW]: 'siliconflow',
  [LLMFactory.PPIO]: 'ppio',
  [LLMFactory.ZeroOneAI]: 'yi',
  [LLMFactory.Replicate]: 'replicate',
  [LLMFactory.TencentHunYuan]: 'hunyuan',
  [LLMFactory.XunFeiSpark]: 'spark',
  [LLMFactory.BaiduYiYan]: 'wenxinyiyan',
  [LLMFactory.FishAudio]: 'fish-audio',
  [LLMFactory.TencentCloud]: 'tencent-cloud',
  [LLMFactory.Anthropic]: 'anthropic',
  [LLMFactory.VoyageAI]: 'voyage',
  [LLMFactory.GoogleCloud]: 'google-cloud',
  [LLMFactory.HuggingFace]: 'huggingface',
  [LLMFactory.YouDao]: 'youdao',
  [LLMFactory.BAAI]: 'baai',
  [LLMFactory.NomicAI]: 'nomic-ai',
  [LLMFactory.JinaAI]: 'jina',
  [LLMFactory.SentenceTransformers]: 'sentence-transformers',
  [LLMFactory.GPUStack]: 'gpustack',
  [LLMFactory.FunASR]: 'funasr',
  [LLMFactory.VLLM]: 'vllm',
  [LLMFactory.GiteeAI]: 'gitee-ai',
  [LLMFactory.XAI]: 'xai',
  [LLMFactory.Ai302]: 'ai302',
  [LLMFactory.DeepInfra]: 'deepinfra',
  [LLMFactory.Meituan]: 'longcat',
  [LLMFactory.Longcat]: 'longcat',
  [LLMFactory.DeerAPI]: 'deerapi',
  [LLMFactory.Grok]: 'grok',
  [LLMFactory.CometAPI]: 'cometapi',
  [LLMFactory.JiekouAI]: 'jiekouai',
  [LLMFactory.TokenPony]: 'tokenpony',
  [LLMFactory.Builtin]: 'builtin',
  [LLMFactory.MinerU]: 'mineru',
  [LLMFactory.PaddleOCR]: 'paddleocr',
  [LLMFactory.N1n]: 'n1n',
  [LLMFactory.Avian]: 'avian',
  [LLMFactory.RAGcon]: 'ragcon',
  [LLMFactory.Perplexity]: 'perplexity',
  [LLMFactory.MWS]: 'mws',
  [LLMFactory.MinerUNet]: 'mineru',
  [LLMFactory.PaddleOCRNet]: 'paddleocr',
  [LLMFactory.SoMark]: 'somark',
  [LLMFactory.Astraflow]: 'astraflow',
  [LLMFactory.AstraflowCN]: 'astraflow',
  [LLMFactory.FastEmbed]: 'fastembed',
  [LLMFactory.FuturMix]: 'futurmix',
  [LLMFactory.SiliconflowIntl]: 'siliconflow',
  [LLMFactory.Xiaomi]: 'xiaomi',
  [LLMFactory.HuaweiCloud]: 'huaweicloud',
  [LLMFactory.OrcaRouter]: 'orcarouter',
  [LLMFactory.Qiniu]: 'qiniu',
  [LLMFactory.TokenHub]: 'tokenhub',
  [LLMFactory.NewAPI]: 'new-api',
  [LLMFactory.FunASR]: 'funasr',
  [LLMFactory.AIMLAPI]: 'aimlapi',
  [LLMFactory.GreenPT]: 'greenpt',
  [LLMFactory.OpenDataLoader]: 'opendataloader',
}

export interface LLMFactoryInterface {
  url?: Record<string, string>
  name: string
  logo: string
  tags: string
  status?: string
  id: string
  create_date?: string
  update_date?: string
  create_time?: number
  update_time?: number
  model_types?: string[]
}

/** Map a stored legacy reference for display only; onChange remains the sole new-value writer. */
export function resolveLLMDisplayValue(
  providers: MyLLMProvider,
  value: string | null | undefined,
  mode: LLMValueMode = 'nameWithProvider',
): string {
  const resolved = resolveLLMValue(providers, value, true)
  if (!resolved.matched) return value?.trim() ?? ''
  const matches = Object.entries(providers).flatMap(([provider, data]) =>
    data.llm
      .filter(
        (model) =>
          isLLMModelEnabled(model) &&
          provider === resolved.providerName &&
          model.name === resolved.modelName,
      )
      .map((model) => getLLMModelValue(model, provider, mode)),
  )
  const unique = [...new Set(matches)]
  return unique.length === 1 ? unique[0] : (value?.trim() ?? '')
}

/**
 * Whether the selected chat model is registered with tool calling. `false`
 * only when its registration says so: a model this list cannot place (the
 * workspace default, a reference that no longer resolves) is not judged.
 */
export function selectedModelToolSupport(
  providers: MyLLMProvider,
  value: string | null | undefined,
): boolean | undefined {
  if (!resolveLLMValue(providers, value, true).matched) return undefined
  const selected = resolveLLMDisplayValue(providers, value)
  for (const [provider, data] of Object.entries(providers)) {
    const model = data.llm.find(
      (item) =>
        isLLMModelEnabled(item) &&
        getLLMModelValue(item, provider) === selected &&
        (item.model_types?.includes('chat') ?? item.type === 'chat'),
    )
    if (model) return model.is_tools
  }
  return undefined
}

export function hasSelectedModelCapability(
  providers: MyLLMProvider,
  value: string | null | undefined,
  capability: MyLLMModel['type'],
): boolean {
  const resolved = resolveLLMValue(providers, value, true)
  if (!resolved.matched) return false
  const selected = resolveLLMDisplayValue(providers, value)
  return Object.entries(providers).some(([provider, data]) =>
    data.llm.some(
      (model) =>
        isLLMModelEnabled(model) &&
        getLLMModelValue(model, provider) === selected &&
        (model.model_types?.includes(capability) ?? model.type === capability),
    ),
  )
}
