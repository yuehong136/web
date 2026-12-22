import { z } from 'zod'
import { apiClient } from '@/api/client'
import { API_BASE_URL } from '@/constants'
import { skillResponse } from '@/api/skill-response'

// Keep the empty composer independent of preview, camera and document schemas.
const methodOptions = z.strictObject({
  enabled: z.boolean(),
  activation: z.boolean(),
  suggest: z.boolean(),
  studio: z.boolean(),
  knowledge: z.boolean().optional(),
  spaces: z.array(
    z.strictObject({
      id: z.string().regex(/^[0-9a-f]{32}$/),
      name: z.string().min(1),
      provider: z.enum(['assets', 'core', 'knowledge']),
    }),
  ),
})

export type MethodOptions = z.infer<typeof methodOptions>
export function getMethodOptions(signal?: AbortSignal) {
  return apiClient.get<MethodOptions>('/v1/skill-use/options', {
    baseURL: `${API_BASE_URL}/api`,
    readResponse: skillResponse(methodOptions),
    signal,
  })
}
