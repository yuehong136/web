import type { ParserSetupFormValue } from './schema'
import { isPdfModelId } from './pdf-pages'
import { normalizeBoolean, normalizeOptionalString } from './value-utils'

export function normalizeOcrSettings(
  fileFormat: string,
  rawValue: ParserSetupFormValue,
  baseValue: ParserSetupFormValue,
) {
  // Serialization can happen before the model inventory loads (for
  // example when saving a different card). Keep only saved provider fields.
  const registered = fileFormat === 'pdf' && isPdfModelId(rawValue.parse_method)
  return {
    mineru_parse_method: registered
      ? rawValue.mineru_parse_method
      : normalizeOptionalString(rawValue.mineru_parse_method) ||
        baseValue.mineru_parse_method,
    mineru_formula_enable: registered
      ? rawValue.mineru_formula_enable
      : normalizeBoolean(
          rawValue.mineru_formula_enable,
          baseValue.mineru_formula_enable,
        ),
    mineru_table_enable: registered
      ? rawValue.mineru_table_enable
      : normalizeBoolean(
          rawValue.mineru_table_enable,
          baseValue.mineru_table_enable,
        ),
    mineru_lang: registered
      ? rawValue.mineru_lang
      : normalizeOptionalString(rawValue.mineru_lang) ||
        normalizeOptionalString(rawValue.lang) ||
        baseValue.mineru_lang,
    paddleocr_parse_method: registered
      ? rawValue.paddleocr_parse_method
      : normalizeOptionalString(rawValue.paddleocr_parse_method) ||
        baseValue.paddleocr_parse_method,
  }
}

export function isPdfOcrProvider(provider?: string) {
  return [
    'MinerU',
    'PaddleOCR',
    'OpenDataLoader',
    'SoMark',
    'Mistral OCR',
  ].includes(provider || '')
}
