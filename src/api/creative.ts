import { z } from 'zod'
import { apiClient, APIError } from '@/api/client'
import { API_BASE_URL } from '@/constants'
import {
  assetSchema,
  branchSchema,
  capabilitySchema,
  cutSchema,
  previewSchema,
  createdProjectSchema,
  listedProjectSchema,
  revisionSchema,
  snapshotSchema,
  studioId,
  usesSchema,
  type Edit,
  type Format,
  type Reference,
} from '@/api/creative-document'

const root = '/v1/creative'
const listSchema = z.object({ items: z.array(listedProjectSchema) })
export const studioConfig = {
  baseURL: API_BASE_URL + '/api',
  cache: 'no-store' as const,
}
export const newId = () => crypto.randomUUID().replaceAll('-', '')
export function studioValue<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success)
    throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'invalid_document')
  return result.data
}
export function studioPart(key: string) {
  if (!studioId.safeParse(key).success)
    throw new APIError(422, 'INVALID_STUDIO_ID', 'studio_not_found')
  return key
}
export const projectPath = (pid: string) =>
  root + '/projects/' + studioPart(pid)
const branchPath = (pid: string, bid: string) =>
  projectPath(pid) + '/branches/' + studioPart(bid)
export function studioWrite(key: string, timeout = 45000) {
  return {
    ...studioConfig,
    timeout,
    headers: { 'Idempotency-Key': studioPart(key) },
  }
}
export function editHeaders(revision: string, key?: string) {
  return {
    ...studioConfig,
    headers: {
      'If-Match': '"' + studioPart(revision) + '"',
      ...(key ? studioWrite(key).headers : {}),
    },
  }
}

export function studioBlob(
  endpoint: string,
  types: string[],
  limit: number,
  signal?: AbortSignal,
) {
  return apiClient.get<Blob>(endpoint, {
    ...studioConfig,
    signal,
    timeout: 240000,
    readResponse: async (response, combined) => {
      const type = response.headers
        .get('content-type')
        ?.split(';')[0]
        .trim()
        .toLowerCase()
      const bytes = Number(response.headers.get('content-length'))
      const invalid = () =>
        new APIError(502, 'INVALID_STUDIO_MEDIA', 'media_offline')
      if (
        response.status !== 200 ||
        !type ||
        !types.includes(type) ||
        !Number.isSafeInteger(bytes) ||
        bytes <= 0 ||
        bytes > limit
      )
        throw invalid()
      const result = await response.blob()
      combined.throwIfAborted()
      if (result.size !== bytes) throw invalid()
      return result
    },
  })
}

export const creative = {
  async capabilities(signal?: AbortSignal) {
    return studioValue(
      capabilitySchema,
      await apiClient.get<unknown>(root + '/capabilities', {
        ...studioConfig,
        signal,
      }),
    )
  },
  async projects(signal?: AbortSignal) {
    return studioValue(
      listSchema,
      await apiClient.get<unknown>(root + '/projects', {
        ...studioConfig,
        signal,
      }),
    ).items
  },
  async create(title: string, format: Format, key = newId()) {
    return studioValue(
      createdProjectSchema,
      await apiClient.post<unknown>(
        root + '/projects',
        { title, format },
        studioWrite(key),
      ),
    )
  },
  async open(pid: string, bid?: string, signal?: AbortSignal) {
    const result = studioValue(
      snapshotSchema,
      await apiClient.get<unknown>(
        projectPath(pid) + (bid ? '?branch_id=' + studioPart(bid) : ''),
        { ...studioConfig, signal },
      ),
    )
    if (
      result.project.id !== pid ||
      (bid && result.revision.branch_id !== bid) ||
      !result.branches.some(
        (b) =>
          b.id === result.revision.branch_id &&
          b.head === result.revision.number,
      )
    )
      throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'invalid_document')
    return result
  },
  async fork(pid: string, revision_id: string, title: string, key = newId()) {
    return studioValue(
      branchSchema,
      await apiClient.post<unknown>(
        projectPath(pid) + '/branches',
        { revision_id, title },
        studioWrite(key),
      ),
    )
  },
  async revision(pid: string, rid: string, signal?: AbortSignal) {
    const result = studioValue(
      revisionSchema,
      await apiClient.get<unknown>(
        projectPath(pid) + '/revisions/' + studioPart(rid),
        { ...studioConfig, signal },
      ),
    )
    if (result.id !== rid)
      throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'invalid_document')
    return result
  },
  async preview(
    pid: string,
    bid: string,
    base: string,
    edit: Edit,
    signal?: AbortSignal,
  ) {
    if (!cutSchema.safeParse(edit.document).success)
      throw new APIError(422, 'INVALID_STUDIO_DOCUMENT', 'invalid_document')
    const result = studioValue(
      previewSchema,
      await apiClient.post<unknown>(branchPath(pid, bid) + '/preview', edit, {
        ...editHeaders(base),
        signal,
      }),
    )
    if (result.base !== base)
      throw new APIError(412, 'STALE_PREVIEW', 'revision_changed')
    return result
  },
  async commit(
    pid: string,
    bid: string,
    base: string,
    edit: Edit,
    proof: string,
    key: string,
  ) {
    const result = studioValue(
      revisionSchema,
      await apiClient.post<unknown>(
        branchPath(pid, bid) + '/commits',
        { ...edit, proof },
        editHeaders(base, key),
      ),
    )
    if (result.parent_id !== base || result.branch_id !== bid)
      throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'invalid_document')
    return result
  },
  async uses(pid: string, asset: string, signal?: AbortSignal) {
    return studioValue(
      usesSchema,
      await apiClient.get<unknown>(
        projectPath(pid) + '/assets/' + studioPart(asset) + '/uses',
        { ...studioConfig, signal },
      ),
    ).items
  },
  async upload(pid: string, file: File, relink?: string, key = newId()) {
    const path =
      projectPath(pid) +
      '/uploads' +
      (relink ? '?replace=' + studioPart(relink) : '')
    if (file.size > 128 * 1024 ** 2)
      throw new APIError(413, 'FILE_SIZE', 'media_too_large')
    return studioValue(
      assetSchema,
      await apiClient.upload<unknown>(
        path,
        file,
        undefined,
        studioWrite(key, 240000),
      ),
    )
  },
  async practice(pid: string, index: number, name: string, key = newId()) {
    if (!Number.isInteger(index) || index < 0 || index > 2)
      throw new APIError(422, 'INVALID_ASSET', 'invalid_media')
    const still = studioValue(
      assetSchema,
      await apiClient.post<unknown>(
        projectPath(pid) + '/samples/windward',
        { index, name },
        studioWrite(key, 120000),
      ),
    )
    if (
      still.kind !== 'image' ||
      still.origin.kind !== 'sample' ||
      still.origin.index !== index
    )
      throw new APIError(502, 'INVALID_ASSET', 'invalid_media')
    return still
  },
  async copy(pid: string, body: Reference, key = newId()) {
    return studioValue(
      assetSchema,
      await apiClient.post<unknown>(
        projectPath(pid) + '/copies',
        body,
        studioWrite(key, 240000),
      ),
    )
  },
  async freeze(pid: string, revision_id: string, name: string, key = newId()) {
    return studioValue(
      assetSchema,
      await apiClient.post<unknown>(
        projectPath(pid) + '/boards',
        { revision_id, name },
        studioWrite(key, 120000),
      ),
    )
  },
  content(
    pid: string,
    asset: string,
    variant: 'poster' | 'proxy' | 'original',
    signal?: AbortSignal,
  ) {
    const types = {
      poster: ['image/webp'],
      proxy: ['image/png', 'audio/mp4', 'video/mp4'],
      original: ['image/png', 'video/mp4', 'application/octet-stream'],
    }
    return studioBlob(
      projectPath(pid) + '/assets/' + studioPart(asset) + '/content/' + variant,
      types[variant],
      192 * 1024 ** 2,
      signal,
    )
  },
}
