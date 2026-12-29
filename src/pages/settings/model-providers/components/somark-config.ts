import { soMarkOptionsSchema } from '@/api/llm-provider-types'
import type { ProviderDraft } from './provider-form-schema'
import type { ProviderFormResult } from './provider-form-candidate'

export const SOMARK_URL = 'https://somark.cn/api/v1'

export const SOMARK_REGIONS = [
  {
    name: 'mainland',
    endpoint: SOMARK_URL,
    purchase: 'https://somark.cn/workbench/purchase',
  },
  {
    name: 'international',
    endpoint: 'https://somark.ai/api/v1',
    purchase: 'https://somark.ai/studio/purchase',
  },
] as const

export const formats = {
  somark_image_format: ['url', 'base64', 'none'],
  somark_formula_format: ['latex', 'mathml', 'ascii'],
  somark_table_format: ['html', 'markdown', 'image'],
} as const

export const switches = {
  somark_enable_text_cross_page: false,
  somark_enable_table_cross_page: false,
  somark_enable_title_level_recognition: false,
  somark_enable_inline_image: false,
  somark_enable_table_image: true,
  somark_enable_image_understanding: true,
  somark_keep_header_footer: false,
}

export type SoMarkOptions = typeof switches & {
  [K in keyof typeof formats]: (typeof formats)[K][number]
}

export const SOMARK_DEFAULTS: SoMarkOptions = {
  somark_image_format: 'url',
  somark_formula_format: 'latex',
  somark_table_format: 'html',
  ...switches,
}

export function soMarkOptions(extra: unknown): SoMarkOptions {
  const parsed = soMarkOptionsSchema.parse(extra ?? {})
  return { ...SOMARK_DEFAULTS, ...parsed }
}

export function buildSoMarkCandidate({
  apiKey,
  baseUrl,
  modelName,
  somark,
}: ProviderDraft): ProviderFormResult {
  const endpoint = baseUrl.trim()
  const key = apiKey.trim()
  let url: URL
  try {
    url = new URL(endpoint)
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^https?:\/\//i.test(endpoint)
    )
      throw Error('invalid-url')
  } catch {
    return { ok: false, error: 'settings.models.somark.invalidUrl' }
  }
  if (/(^|\.)somark\.(cn|ai)\.?$/i.test(url.hostname) && !key)
    return { ok: false, error: 'settings.models.somark.cloudKeyRequired' }
  return {
    ok: true,
    apiKey: key,
    baseUrl: endpoint,
    fields: {
      llm_factory: 'SoMark',
      llm_name: modelName.trim(),
      mdl_type: 'ocr',
      max_tokens: 0,
      extra: {
        ...soMarkOptions(somark),
        somark_cs_format: 'image',
      },
    },
  }
}
