import { APIError, apiClient } from '@/api/client'
import { knowledgeRestConfig } from '@/api/knowledge-config'
import { withBinaryAbort } from './binary-response'

export type DocumentImageSource =
  | { kind: 'dataset'; imageId: string }
  | { kind: 'canonical'; url: string }
  | { kind: 'runtime'; fileId: string }

/** A shared Agent's session, as whoever opened its link holds it: the share token, and no account. */
export interface SharedRun {
  agentId: string
  sessionId: string
  betaToken: string
}

export const documentImageKeys = {
  all: () => ['document-images'] as const,
  image: (epoch: number, url: string) =>
    [...documentImageKeys.all(), epoch, url] as const,
}

const invalidSource = () => new APIError(400, '101', 'Invalid image request.')
const invalidImage = (status = 415) =>
  new APIError(status, '102', 'Image data is invalid.')
function validCompoundId(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const separator = value.indexOf('-')
  return Boolean(
    value.length <= 1024 &&
    separator > 0 &&
    value.slice(0, separator).trim() &&
    value.slice(separator + 1).trim() &&
    [...value].every(
      (character) =>
        character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127,
    ),
  )
}

function imageApiBase(baseURL: string, pageOrigin: string | undefined): URL {
  const base = new URL(`${baseURL.replace(/\/$/, '')}/v1/`, pageOrigin)
  if (
    !['http:', 'https:'].includes(base.protocol) ||
    base.username ||
    base.password
  )
    throw invalidSource()
  return base
}

/** Shared runs read tool images in their own session and dataset images by ID only. */
export function resolveSharedRunImageUrl(
  sharedRun: SharedRun,
  source: DocumentImageSource,
  baseURL = knowledgeRestConfig.baseURL,
  pageOrigin = typeof window === 'undefined'
    ? undefined
    : window.location.origin,
): string {
  if (!sharedRun.agentId || !sharedRun.sessionId || !sharedRun.betaToken.trim())
    throw invalidSource()
  if (source.kind === 'dataset')
    return resolveDocumentImageUrl(source, baseURL, pageOrigin)
  if (source.kind !== 'runtime' || !/^[a-f0-9]{32}$/.test(source.fileId))
    throw invalidSource()
  const base = imageApiBase(baseURL, pageOrigin)
  return `${base.href}agentbots/${encodeURIComponent(sharedRun.agentId)}/sessions/${encodeURIComponent(sharedRun.sessionId)}/images/${source.fileId}`
}

/** Raw IDs and already encoded canonical URLs have separate trust boundaries. */
export function resolveDocumentImageUrl(
  source: DocumentImageSource,
  baseURL = knowledgeRestConfig.baseURL,
  pageOrigin = typeof window === 'undefined'
    ? undefined
    : window.location.origin,
): string {
  const base = imageApiBase(baseURL, pageOrigin)
  if (source.kind === 'dataset') {
    if (!validCompoundId(source.imageId)) throw invalidSource()
    return `${base.href}documents/images/${encodeURIComponent(source.imageId)}`
  }
  if (source.kind === 'runtime') {
    if (!/^[a-f0-9]{32}$/.test(source.fileId)) throw invalidSource()
    return `${base.href}documents/runtime/${source.fileId}/image`
  }
  return parseDatasetImageUrl(source.url, base).href
}

/** Only the validated dataset ID is passed to a share or account image reader. */
export function getDatasetImageId(
  url: string,
  baseURL = knowledgeRestConfig.baseURL,
  pageOrigin = typeof window === 'undefined'
    ? undefined
    : window.location.origin,
): string | null {
  if (!url.includes('/documents/images/')) return null
  try {
    return parseDatasetImageUrl(url, imageApiBase(baseURL, pageOrigin)).imageId
  } catch {
    return null
  }
}

function parseDatasetImageUrl(raw: string, base: URL) {
  if (
    typeof raw !== 'string' ||
    !raw ||
    raw.startsWith('//') ||
    /[\s\\]/.test(raw) ||
    /%(?![a-f0-9]{2})/i.test(raw) ||
    (!raw.startsWith('/') && !/^https?:\/\//.test(raw))
  )
    throw invalidSource()
  let url: URL
  try {
    url = new URL(raw, base.origin)
  } catch {
    throw invalidSource()
  }
  const prefix = `${base.pathname}documents/images/`
  if (
    url.origin !== base.origin ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.pathname.startsWith(prefix)
  )
    throw invalidSource()
  let imageId: string
  try {
    imageId = decodeURIComponent(url.pathname.slice(prefix.length))
  } catch {
    throw invalidSource()
  }
  if (!validCompoundId(imageId)) throw invalidSource()
  return { href: url.href, imageId }
}

const rasterTypes = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/bmp',
])

function signatureMatches(type: string, b: Uint8Array): boolean {
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...b.slice(start, end))
  switch (type) {
    case 'image/png':
      return [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => b[i] === v)
    case 'image/jpeg':
      return b[0] === 255 && b[1] === 216 && b[2] === 255
    case 'image/gif':
      return ['GIF87a', 'GIF89a'].includes(ascii(0, 6))
    case 'image/webp':
      return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP'
    case 'image/bmp':
      return ascii(0, 2) === 'BM'
    default:
      return false
  }
}

/**
 * No object URL exists until status, MIME, signature and native decoding pass.
 * In a shared run the share token is the whole credential: the browser's own
 * account is neither sent with the request nor signed out by a refusal.
 */
export async function readDocumentImage(
  source: DocumentImageSource,
  signal?: AbortSignal,
  sharedRun: SharedRun | null = null,
): Promise<Blob> {
  const url = sharedRun
    ? resolveSharedRunImageUrl(sharedRun, source)
    : resolveDocumentImageUrl(source)
  return apiClient.get<Blob>(url, {
    signal,
    redirect: 'error',
    cache: 'no-store',
    ...(sharedRun && {
      skipAuth: true,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { Authorization: `Bearer ${sharedRun.betaToken}` },
    }),
    readResponse: async (response, combinedSignal) => {
      const mime = response.headers
        .get('content-type')
        ?.split(';')[0]
        .trim()
        .toLowerCase()
      if (mime === 'application/json') {
        const body: unknown = await response.json().catch(() => null)
        const code =
          body &&
          typeof body === 'object' &&
          'code' in body &&
          typeof body.code === 'number' &&
          Number.isInteger(body.code)
            ? String(body.code)
            : 'HTTP_ERROR'
        throw new APIError(
          response.status,
          code === '0' ? '102' : code,
          'Image could not be read.',
        )
      }
      if (response.status !== 200)
        throw new APIError(
          response.status,
          'HTTP_ERROR',
          'Image could not be read.',
        )
      if (!mime || !rasterTypes.has(mime)) throw invalidImage(response.status)
      const blob = await response.blob()
      combinedSignal.throwIfAborted()
      if (
        !blob.size ||
        !signatureMatches(
          mime,
          new Uint8Array(await blob.slice(0, 12).arrayBuffer()),
        )
      )
        throw invalidImage()
      try {
        const decoding = createImageBitmap(blob)
        // Native decoding can finish after cancellation; always close its result.
        void decoding.then(
          (bitmap) => bitmap.close(),
          () => {},
        )
        await withBinaryAbort(decoding, combinedSignal)
      } catch {
        combinedSignal.throwIfAborted()
        throw invalidImage()
      }
      combinedSignal.throwIfAborted()
      return blob
    },
  })
}
