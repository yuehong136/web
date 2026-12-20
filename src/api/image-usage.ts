import { z } from 'zod'
import { imageUsageMetrics } from '@/api/image-usage-metrics'
import { API_BASE_URL } from '@/constants'
import { apiClient, APIError } from './client'

const count = z.number().int().nonnegative().safe()
const summary = z.object({
  scope: z.enum(['mine', 'tenant']),
  days: z.union([z.literal(1), z.literal(7), z.literal(30)]),
  can_view_tenant: z.boolean(),
  totals: imageUsageMetrics,
  groups: count,
  items: z.array(
    imageUsageMetrics.safeExtend({
      provider: z.string(),
      model_name: z.string(),
      agent_id: z.string().nullable(),
      agent_name: z.string().nullable(),
      source: z.enum(['agent', 'chat', 'studio', 'probe', 'other']),
      operation: z.enum(['generate', 'edit', 'mask', 'layers']),
    }),
  ),
})

export type ImageUsageSummary = z.infer<typeof summary>
export type ImageUsageFilter = Pick<ImageUsageSummary, 'scope' | 'days'>

export async function fetchImageUsage(
  filter: ImageUsageFilter,
  signal?: AbortSignal,
): Promise<ImageUsageSummary> {
  const response: unknown = await apiClient.get('/v1/image-usage', {
    baseURL: `${API_BASE_URL}/api`,
    params: filter,
    signal,
  })
  const parsed = summary.safeParse(response)
  if (
    !parsed.success ||
    parsed.data.scope !== filter.scope ||
    parsed.data.days !== filter.days ||
    (filter.scope === 'tenant' && !parsed.data.can_view_tenant)
  )
    throw new APIError(502, 'INVALID_IMAGE_USAGE', 'Invalid image usage report')
  return parsed.data
}
