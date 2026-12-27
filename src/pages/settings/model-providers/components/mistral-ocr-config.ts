import type { ProviderFormResult } from './provider-form-candidate'
import type { ProviderDraft } from './provider-form-schema'

export const MISTRAL_OCR_MODEL = 'mistral-ocr-latest'
export const MISTRAL_OCR_URL = 'https://api.mistral.ai/v1'

export function buildMistralOcrCandidate(
  draft: ProviderDraft,
): ProviderFormResult {
  const key = draft.apiKey.trim()
  if (!key || key.startsWith('{') || key.startsWith('[') || /[\r\n]/.test(key))
    return { ok: false, error: 'settings.models.mistralOcr.keyRequired' }
  const baseUrl = draft.baseUrl.trim().replace(/\/+$/, '')
  try {
    const url = new URL(baseUrl)
    if (
      !/^https?:\/\//i.test(baseUrl) ||
      url.username ||
      url.password ||
      /[?#\\]/.test(baseUrl)
    )
      throw Error('invalid-url')
  } catch {
    return { ok: false, error: 'settings.models.mistralOcr.invalidUrl' }
  }
  return {
    ok: true,
    apiKey: '',
    baseUrl,
    fields: {
      llm_factory: 'Mistral OCR',
      llm_name: MISTRAL_OCR_MODEL,
      mdl_type: 'ocr',
      max_tokens: 8192,
      api_key: {
        api_key: key,
        mistral_ocr_table_format: draft.mistralFormat,
        mistral_ocr_keep_header_footer: draft.mistralKeepHeaders,
      },
    },
  }
}
