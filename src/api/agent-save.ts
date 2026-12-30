import { API_BASE_URL } from '@/constants'
import { apiClient } from './client'
import { APIError } from './client-types'

export type AgentSaveReceipt = { update_time: number }

export const validSaveTime = (time: number) =>
  Number.isSafeInteger(time) && time > 0 && time <= 8_640_000_000_000_000

/** A PUT reports the time of that write, without returning the whole graph. */
export async function updateAgent(id: string, changes: object) {
  const result = await apiClient.put<AgentSaveReceipt>(
    `/agents/${encodeURIComponent(id)}`,
    changes,
    { baseURL: `${API_BASE_URL}/api` },
  )
  if (!validSaveTime(result?.update_time))
    throw new APIError(502, 'INVALID_AGENT_RECEIPT', 'Missing canvas save time')
  return { update_time: result.update_time }
}
