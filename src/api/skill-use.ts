import { z } from 'zod'
import isEqual from 'lodash/isEqual'
import { apiClient, APIError } from '@/api/client'
import { API_BASE_URL } from '@/constants'
import { skillResponse } from '@/api/skill-response'
import {
  methodKey,
  methodOptions,
  methodHits,
  methodSearch,
  methodRequest,
  methodPreview,
  matchesMethods,
  type MethodRequest,
  type MethodSearch,
} from '@/api/skill-use-contract'

const root = '/v1/skill-use'
const config = <T>(schema: z.ZodType<T>, signal?: AbortSignal) => ({
  baseURL: `${API_BASE_URL}/api`,
  readResponse: skillResponse(schema),
  signal,
})
function check(valid: boolean) {
  if (!valid)
    throw new APIError(
      502,
      'INVALID_SKILL_RESPONSE',
      'Unexpected skill disclosure',
    )
}

export const skillUse = {
  options: (signal?: AbortSignal) =>
    apiClient.get<z.infer<typeof methodOptions>>(
      root + '/options',
      config(methodOptions, signal),
    ),
  async discover(input: MethodSearch, signal?: AbortSignal) {
    const s = methodSearch.parse(input)
    const page = await apiClient.post<z.infer<typeof methodHits>>(
      root + '/discover',
      s,
      config(methodHits, signal),
    )
    check(
      (page.next === null || page.next > s.offset) &&
        page.items.every(
          ({ address: a }) =>
            a.provider === s.provider &&
            (!s.space_id || a.space_id === s.space_id),
        ),
    )
    return page
  },
  async preview(input: MethodRequest, signal?: AbortSignal) {
    const s = methodRequest.parse(input)
    const p = await apiClient.post<z.infer<typeof methodPreview>>(
      root + '/preview',
      s,
      config(methodPreview, signal),
    )
    check(
      p.host === s.host &&
        (!s.implicit || p.automatic) &&
        methodKey(s.address) === methodKey(p.pin) &&
        (!s.expected || isEqual(s.expected, p.pin)) &&
        matchesMethods(
          [{ pin: p.pin, files: s.files, implicit: s.implicit }],
          [p.context],
        ) &&
        s.files.every((file) =>
          p.resources.some((r) => r.readable && r.path === file),
        ),
    )
    return p
  },
}
