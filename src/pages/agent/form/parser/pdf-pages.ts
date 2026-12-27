import type { ParserSetupFormValue } from './schema'
import { cloneValue, normalizeOptionalString } from './value-utils'

// Graph hydration runs on first paint. Keep these defaults independent
// of the form schema, which is needed only while editing a parser.
export const allPdfPages = 100000

export function isPdfModelId(value?: string) {
  return /^[0-9a-f]{32}$/.test(value?.trim() || '')
}

export function pdfMethod(method?: string, layout?: string) {
  if (isPdfModelId(method)) return method?.trim()
  const legacy = layout?.trim().toLowerCase()
  if (legacy?.startsWith('mineru') || legacy?.includes('@mineru'))
    return 'mineru'
  return method?.trim() || layout?.trim() || undefined
}

export function uploadsWholePdf(method: string | undefined) {
  const provider = method?.split('@').at(-1)?.trim().toLowerCase()
  return [
    'docling',
    'tcadp',
    'tcadp_parser',
    'tcadp parser',
    'mineru',
    'somark',
    'paddleocr',
    'opendataloader',
  ].includes(provider || '')
}

export function normalizePdfSetup(
  raw: ParserSetupFormValue,
  defaults: ParserSetupFormValue,
) {
  const method = normalizeOptionalString(raw.parse_method)
  const layout = normalizeOptionalString(raw.layout_recognizer)
  return {
    parse_method: pdfMethod(method, layout) || defaults.parse_method,
    // Canonicalize the old layout once so a later manual switch wins.
    layout_recognizer: undefined,
    pages: cloneValue(raw.pages ?? defaults.pages),
  }
}
