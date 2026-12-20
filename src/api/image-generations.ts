import { z } from 'zod'
import type { ArtworkContext } from '@/api/image-artworks'
import { imageUsageMetrics } from '@/api/image-usage-metrics'
import { API_BASE_URL } from '@/constants'
import { apiClient, APIError } from './client'

const id = z.string().regex(/^[0-9a-f]{32}$/)
const batchUsage = imageUsageMetrics.safeExtend({ batch_id: id })
const pixel = z.number().int().nonnegative()
const placement = z.object({
  z_index: z.number().int().min(0).max(99),
  bounds: z
    .array(pixel)
    .length(4)
    .refine(([left, top, right, bottom]) => right > left && bottom > top),
})
const generatedImage = z
  .object({
    id,
    name: z.string().min(1),
    url: z.string(),
    mime_type: z.enum(['image/png', 'image/jpeg', 'image/webp']),
    size: z.number().int().positive(),
    // Optional layout hints must never make a legacy or otherwise readable file inaccessible.
    width: z.number().int().positive().optional().catch(undefined),
    height: z.number().int().positive().optional().catch(undefined),
    layer: placement.optional().catch(undefined),
  })
  .refine(
    (image) => image.url === `/api/v1/documents/runtime/${image.id}/image`,
  )
const batch = z
  .object({
    id,
    request_id: z.string().min(1),
    source: z.enum(['studio', 'chat']),
    saved: z.boolean(),
    edit_candidate: z.boolean().optional(),
    edit_target: z
      .object({ artwork_id: id, version_id: id, edit_id: id, task_id: id })
      .optional()
      .catch(undefined),
    background_candidate: z.boolean().optional(),
    layout_target: z
      .object({ artwork_id: id, version_id: id, draft_id: id })
      .optional()
      .catch(undefined),
    model_id: id,
    model_name: z.string(),
    provider: z.string(),
    chat_id: id.nullable(),
    session_id: id.nullable(),
    prompt: z.string(),
    params: z.record(z.string(), z.unknown()),
    image_ids: z.array(id),
    mask_file_id: id.nullable(),
    state: z.enum(['queued', 'running', 'succeeded', 'failed', 'unknown']),
    error_code: z.string().nullable(),
    created_at: z.string().datetime({ offset: true }),
    images: z.array(generatedImage),
    artwork: z
      .object({
        id,
        version_ids: z.array(id.nullable()).max(100),
        removed_indexes: z.array(pixel.max(99)).max(100).optional(),
        link_state: z.enum(['pending', 'ready', 'degraded']),
      })
      .optional()
      .catch(undefined),
  })
  .refine((value) => (value.state === 'succeeded') === value.images.length > 0)
const gallery = z.object({ items: z.array(batch), next_cursor: id.nullable() })
export type GeneratedImage = z.infer<typeof generatedImage>
export type ImageBatch = z.infer<typeof batch>
export type ImageRequest = Pick<
  ImageBatch,
  'request_id' | 'source' | 'model_id' | 'prompt'
> & { artwork_context?: ArtworkContext } & Partial<
    Pick<
      ImageBatch,
      'params' | 'image_ids' | 'mask_file_id' | 'chat_id' | 'session_id'
    >
  >

const path = '/v1/image-generations'
const config = { baseURL: `${API_BASE_URL}/api` }
const invalid = () =>
  new APIError(502, 'INVALID_IMAGE_BATCH', 'Invalid image generation response')
function detailPath(batchId: string) {
  if (!id.safeParse(batchId).success) throw invalid()
  return `${path}/${batchId}`
}

export function isImagePending(value: ImageBatch) {
  return value.state === 'queued' || value.state === 'running'
}

export function isImageLinking(value: ImageBatch) {
  return value.state === 'succeeded' && value.artwork?.link_state === 'pending'
}

export const imageGenerations = {
  async submit(body: ImageRequest) {
    const parsed = batch.safeParse(
      await apiClient.post<unknown>(path, body, config),
    )
    if (
      !parsed.success ||
      parsed.data.request_id !== body.request_id ||
      parsed.data.model_id !== body.model_id ||
      parsed.data.source !== body.source ||
      parsed.data.session_id !== (body.session_id ?? null) ||
      parsed.data.chat_id !== (body.chat_id ?? null)
    )
      throw invalid()
    return parsed.data
  },
  async detail(batchId: string, signal?: AbortSignal) {
    const parsed = batch.safeParse(
      await apiClient.get<unknown>(detailPath(batchId), { ...config, signal }),
    )
    if (!parsed.success || parsed.data.id !== batchId) throw invalid()
    return parsed.data
  },
  async usage(batchId: string, signal?: AbortSignal) {
    const parsed = batchUsage.safeParse(
      await apiClient.get<unknown>(`${detailPath(batchId)}/usage`, {
        ...config,
        signal,
      }),
    )
    if (!parsed.success || parsed.data.batch_id !== batchId)
      throw new APIError(
        502,
        'INVALID_IMAGE_USAGE',
        'Invalid image batch usage',
      )
    return parsed.data
  },
  async list(cursor?: string, signal?: AbortSignal) {
    const parsed = gallery.safeParse(
      await apiClient.get<unknown>(path, {
        ...config,
        signal,
        params: { limit: 20, ...(cursor ? { cursor } : {}) },
      }),
    )
    if (!parsed.success || (cursor && cursor === parsed.data.next_cursor))
      throw invalid()
    return parsed.data
  },
  async save(batchId: string) {
    const parsed = batch.safeParse(
      await apiClient.post<unknown>(`${detailPath(batchId)}/save`, {}, config),
    )
    if (!parsed.success || parsed.data.id !== batchId || !parsed.data.saved)
      throw invalid()
    return parsed.data
  },
  async remove(batchId: string) {
    if ((await apiClient.delete<unknown>(detailPath(batchId), config)) !== true)
      throw invalid()
  },
}
