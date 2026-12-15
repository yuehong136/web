import { API_BASE_URL } from '@/constants'

const RUNTIME_IMAGE_PATH =
  /^\/api\/v1\/documents\/runtime\/([a-f0-9]{32})\/image$/

/**
 * The file ID in a link to a runtime image on this API: what an Agent tool
 * writes for an image it made. The link needs the user's token, so it is read
 * through the document image loader, never by a bare <img>.
 */
export const getRuntimeImageFileId = (url?: string): string | null => {
  if (!url || url !== url.trim() || url.startsWith('//')) return null

  try {
    const apiOrigin = new URL(API_BASE_URL).origin
    const parsed = url.startsWith('/') ? new URL(url, apiOrigin) : new URL(url)
    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      parsed.origin !== apiOrigin ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash
    ) {
      return null
    }
    return RUNTIME_IMAGE_PATH.exec(parsed.pathname)?.[1] ?? null
  } catch {
    return null
  }
}
