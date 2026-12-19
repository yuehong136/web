import { APIError, apiClient } from './client'
import { knowledgeRestConfig } from './knowledge-config'

function sharedDocumentConfig(
  docId: string,
  betaToken: string,
  signal?: AbortSignal,
) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(docId) || !betaToken.trim())
    throw new APIError(400, '101', 'Invalid shared document request.')
  return {
    ...knowledgeRestConfig,
    signal,
    skipAuth: true,
    headers: { Authorization: `Bearer ${betaToken}` },
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
  } as const
}

/** A share credential can never be sent to a supplied URL or to the download route. */
export async function readSharedPreview(
  docId: string,
  betaToken: string,
  signal?: AbortSignal,
) {
  return apiClient.get<Blob>(
    `/documents/${encodeURIComponent(docId)}/preview`,
    {
      ...sharedDocumentConfig(docId, betaToken, signal),
      readResponse: async (response) => {
        const mime = response.headers
          .get('content-type')
          ?.split(';')[0]
          .trim()
          .toLowerCase()
        if (response.status !== 200 || !mime || /html|json|svg/.test(mime))
          throw new APIError(response.status, '102', 'Invalid shared preview.')
        const blob = await response.blob()
        if (!blob.size) throw new APIError(415, '102', 'Empty shared preview.')
        return blob
      },
    },
  )
}

export async function readSharedThumbnail(
  docId: string,
  betaToken: string,
  signal?: AbortSignal,
) {
  const data = await apiClient.get<Record<string, unknown>>('/thumbnails', {
    ...sharedDocumentConfig(docId, betaToken, signal),
    responseContract: 'rest200',
    params: { doc_ids: docId },
  })
  const value = data?.[docId]
  if (typeof value !== 'string') return null
  if (
    /^data:image\/(?:png|jpeg|webp|gif|bmp);base64,[a-z0-9+/]+=*$/i.test(value)
  )
    return { inline: value }
  const match = /^\/api\/v1\/documents\/images\/([^?#/\\\s]+)$/.exec(value)
  if (!match) return null
  // Convert back to a raw compound ID. The image reader rebuilds the trusted URL.
  try {
    return { imageId: decodeURIComponent(match[1]) }
  } catch {
    return null
  }
}
