/**
 * How the provider catalog is grouped for browsing. The server lists providers
 * by capability only, so the kind of vendor is kept here, by the catalog's own
 * names. A provider that is not listed lands in `other` and is still found
 * under "All" and by search.
 */
export const PROVIDER_CATEGORIES = [
  'international',
  'china',
  'aggregator',
  'local',
  'parsing',
  'other',
] as const
export type ProviderCategory = (typeof PROVIDER_CATEGORIES)[number]

const MEMBERS: Record<Exclude<ProviderCategory, 'other'>, readonly string[]> = {
  international: [
    'OpenAI',
    'Anthropic',
    'Gemini',
    'Google Cloud',
    'Azure-OpenAI',
    'Bedrock',
    'Mistral',
    'Cohere',
    'GreenPT',
    'Groq',
    'xAI',
    'Perplexity',
    'NVIDIA',
    'Jina',
    'Voyage AI',
    'Upstage',
    'HuggingFace',
    'Fish Audio',
  ],
  china: [
    'Tongyi-Qianwen',
    'DeepSeek',
    'ZHIPU-AI',
    'Moonshot',
    'BaiduYiyan',
    'VolcEngine',
    'Kling',
    'Tencent Hunyuan',
    'Tencent Cloud',
    'XunFei Spark',
    'MiniMax',
    'StepFun',
    'BaiChuan',
    'Youdao',
    'BAAI',
    'LongCat',
  ],
  aggregator: [
    'New API',
    'aimlapi.com',
    'OpenRouter',
    'SILICONFLOW',
    'TogetherAI',
    'DeepInfra',
    'Replicate',
    'NovitaAI',
    'PPIO',
    'ModelScope',
    'GiteeAI',
    '302.AI',
    'CometAPI',
    'DeerAPI',
    'FuturMix',
    'Jiekou.AI',
    'TokenPony',
    'n1n',
    'Astraflow',
    'Astraflow-CN',
    'Avian',
    'RAGcon',
  ],
  local: [
    'Ollama',
    'OpenAI-API-Compatible',
    'FunASR',
    'VLLM',
    'LM-Studio',
    'Xinference',
    'LocalAI',
    'GPUStack',
    'Builtin',
  ],
  parsing: ['MinerU', 'Mistral OCR', 'PaddleOCR', 'SoMark', 'OpenDataLoader'],
}

const BY_NAME = new Map<string, ProviderCategory>(
  Object.entries(MEMBERS).flatMap(([category, names]) =>
    names.map((name) => [name.toLowerCase(), category as ProviderCategory]),
  ),
)

/** The catalog group of a provider name; unknown names are `other`. */
export const providerCategory = (name: string): ProviderCategory =>
  BY_NAME.get(name.toLowerCase()) ?? 'other'
