// Graph hydration runs on first paint. Keep these defaults independent
// of the form schema, which is needed only while editing a parser.
export const allPdfPages = 100000

export function pdfMethod(method?: string, layout?: string) {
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
