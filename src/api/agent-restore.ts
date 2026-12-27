import { API_BASE_URL } from '@/constants'
import type { AgentDsl } from '@/types/agent'
import { apiClient } from './client'

/** Puts a stored canvas in the place of the current one. Everything that is
 * not sent, the name among it, stays as it is. */
export const replaceAgentDsl = (agentId: string, dsl: AgentDsl) =>
  apiClient.put<unknown>(
    `/agents/${encodeURIComponent(agentId)}`,
    { dsl },
    { baseURL: `${API_BASE_URL}/api` },
  )
