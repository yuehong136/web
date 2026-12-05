export const PADDLEOCR_ALGORITHMS = [
  'PaddleOCR-VL-1.6',
  'PaddleOCR-VL-1.5',
  'PaddleOCR-VL',
  'PP-OCRv6',
  'PP-OCRv5',
  'PP-StructureV3',
] as const

export type PaddleOCRAlgorithm = (typeof PADDLEOCR_ALGORITHMS)[number]
export const DEFAULT_PADDLEOCR_ALGORITHM: PaddleOCRAlgorithm = 'PaddleOCR-VL'

export const DEFAULT_PADDLEOCR_BASE_URL = 'https://paddleocr.aistudio-app.com'

const JOBS_PATH = '/api/v2/ocr/jobs'

/** Older servers read only the full inference URL, including for cloud jobs. */
function jobEndpoint(apiUrl: string): string {
  const url = new URL(apiUrl)
  const path = url.pathname.replace(/\/+$/, '')
  if (path.endsWith(JOBS_PATH)) return apiUrl
  url.pathname = path.replace(/\/api$/, '') + JOBS_PATH
  return url.toString()
}

export function isPaddleOCRJobUrl(apiUrl: string): boolean {
  try {
    const url = new URL(apiUrl.trim() || DEFAULT_PADDLEOCR_BASE_URL)
    const path = url.pathname.replace(/\/+$/, '')
    return (
      url.hostname === new URL(DEFAULT_PADDLEOCR_BASE_URL).hostname ||
      path === '' ||
      path === '/api' ||
      path.endsWith(JOBS_PATH)
    )
  } catch {
    return false
  }
}

export function buildPaddleOCRParams({
  modelName,
  apiUrl,
  accessToken,
  algorithm,
}: {
  modelName: string
  apiUrl: string
  accessToken: string
  algorithm: string
}) {
  if (!modelName.trim()) {
    return { ok: false, error: 'modelNameRequired' } as const
  }
  const endpoint = apiUrl.trim()
  if (endpoint) {
    try {
      const url = new URL(endpoint)
      if (
        !['http:', 'https:'].includes(url.protocol) ||
        !url.hostname ||
        url.username ||
        url.password ||
        url.hash
      ) {
        return { ok: false, error: 'apiUrlInvalid' } as const
      }
    } catch {
      return { ok: false, error: 'apiUrlInvalid' } as const
    }
  }
  if (!PADDLEOCR_ALGORITHMS.some((value) => value === algorithm)) {
    return { ok: false, error: 'algorithmUnsupported' } as const
  }
  const job = isPaddleOCRJobUrl(endpoint)
  if (job && !accessToken.trim()) {
    return { ok: false, error: 'jobTokenRequired' } as const
  }
  const config = {
    ...(endpoint
      ? job
        ? {
            paddleocr_base_url: endpoint,
            paddleocr_api_url: jobEndpoint(endpoint),
          }
        : { paddleocr_api_url: endpoint }
      : {}),
    paddleocr_algorithm: algorithm,
    ...(accessToken.trim()
      ? { paddleocr_access_token: accessToken.trim() }
      : {}),
  }
  return {
    ok: true,
    params: {
      llm_name: modelName.trim(),
      mdl_type: 'ocr',
      max_tokens: 0,
      llm_factory: 'PaddleOCR',
      api_key: config,
      api_base: '',
    },
  } as const
}
