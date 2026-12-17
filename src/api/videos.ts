import { z } from 'zod'
import { API_BASE_URL } from '@/constants'
import { apiClient, APIError } from './client'
import type { TenantModel } from './llm-provider-types'

const id = z.string().regex(/^[a-f0-9]{32}$/)
const maxBytes = 128 * 1024 * 1024
export const MAX_FRAME_BYTES = 10 * 1024 * 1024
const input = z.object({
  request_id: z.string().regex(/^[a-zA-Z0-9_-]{8,96}$/),
  model_id: id,
  frame_id: id.nullable(),
  prompt: z.string().trim().min(1).max(2000),
  seconds: z.union([z.literal(5), z.literal(10)]),
  size: z.enum(['1280x720', '720x1280']),
})
const video = input
  .extend({
    id,
    object: z.literal('video'),
    model: z.string().min(1),
    provider: z.string().min(1),
    created_at: z.number().int().nonnegative(),
    updated_at: z.number().int().nonnegative(),
    status: z.enum([
      'submitting',
      'queued',
      'running',
      'copying',
      'copy_failed',
      'succeeded',
      'failed',
      'cancelled',
      'expired',
      'unknown',
    ]),
    error_code: z.string().nullable(),
    bytes: z.number().int().positive().max(maxBytes).nullable(),
    total_tokens: z.number().int().nonnegative().nullable(),
    cost_usd: z.number().nonnegative().nullable(),
  })
  .refine((item) => item.status !== 'succeeded' || item.bytes !== null)
const history = z.object({ items: z.array(video), next_cursor: id.nullable() })
export type VideoRequest = z.infer<typeof input>
export type VideoJob = z.infer<typeof video>

// Keep the interactive allowlist aligned with common/video_protocol.py.
const supported: Record<string, readonly string[]> = {
  VolcEngine: [
    'doubao-seedance-2-5-260628',
    'doubao-seedance-2-5-flash-261115',
  ],
  'Google Cloud': ['gemini-omni-1.2-flash'],
}
export function supportsVideo(model: TenantModel) {
  return (
    model.effective_status === 'active' &&
    model.model_types.includes('video_generation') &&
    Object.hasOwn(supported, model.provider_name) &&
    supported[model.provider_name].includes(model.name)
  )
}
export function awaitingVideo({ status }: VideoJob) {
  return ['submitting', 'queued', 'running', 'copying', 'copy_failed'].includes(
    status,
  )
}
export function canCancelVideo({ provider, status }: VideoJob) {
  return provider === 'Google Cloud'
    ? status === 'queued' || status === 'running'
    : provider === 'VolcEngine' && status === 'queued'
}
const root = '/v1/videos'
const config = { baseURL: API_BASE_URL + '/api', cache: 'no-store' as const }
const invalid = () =>
  new APIError(502, 'INVALID_VIDEO_RESPONSE', 'Unexpected video response')
function path(value: string) {
  if (!id.safeParse(value).success) throw invalid()
  return root + '/' + value
}
function readJob(value: unknown) {
  const parsed = video.safeParse(value)
  if (!parsed.success) throw invalid()
  return parsed.data
}
export const videos = {
  async submit(body: VideoRequest) {
    const parsed = input.safeParse(body)
    if (!parsed.success)
      throw new APIError(422, 'INVALID_VIDEO_REQUEST', 'Invalid video request')
    const job = readJob(
      await apiClient.post<unknown>(root, parsed.data, {
        ...config,
        timeout: 190000,
      }),
    )
    if (
      job.request_id !== body.request_id ||
      job.model_id !== body.model_id ||
      job.frame_id !== body.frame_id ||
      job.seconds !== body.seconds ||
      job.size !== body.size
    )
      throw invalid()
    return job
  },
  async list(cursor?: string, signal?: AbortSignal) {
    const data = history.safeParse(
      await apiClient.get<unknown>(root, {
        ...config,
        params: { limit: 20, cursor },
        signal,
      }),
    )
    if (!data.success || (cursor && cursor === data.data.next_cursor))
      throw invalid()
    return data.data
  },
  async cancel(jobId: string) {
    const job = readJob(
      await apiClient.post<unknown>(
        path(jobId) + '/cancel',
        {},
        { ...config, timeout: 190000 },
      ),
    )
    if (job.id !== jobId) throw invalid()
    return job
  },
  async remove(jobId: string) {
    if ((await apiClient.delete<unknown>(path(jobId), config)) !== true)
      throw invalid()
  },
  async content(job: VideoJob, signal?: AbortSignal) {
    if (job.status !== 'succeeded' || !job.bytes || job.bytes > maxBytes)
      throw invalid()
    return apiClient.get<Blob>(path(job.id) + '/content', {
      ...config,
      signal,
      timeout: 180000,
      redirect: 'error',
      readResponse: async (response, combined) => {
        const mime = response.headers
          .get('content-type')
          ?.split(';')[0]
          .trim()
          .toLowerCase()
        if (
          response.status !== 200 ||
          mime !== 'video/mp4' ||
          Number(response.headers.get('content-length')) !== job.bytes
        )
          throw invalid()
        const blob = await response.blob()
        combined.throwIfAborted()
        if (
          blob.size !== job.bytes ||
          blob.size < 16 ||
          (await blob.slice(4, 8).text()) !== 'ftyp'
        )
          throw invalid()
        return blob
      },
    })
  },
}
