import { API_BASE_URL } from '@/constants'
import {
  AgentCanvasCategory,
  type AgentDsl,
  type AgentFlow,
} from '@/types/agent'
import { apiClient, APIError, type ApiEnvelope } from './client'

/** Both servers expect object DSL, defaulting to a private unpublished agent.
 * Keep a snapshot's identity, owner, release and tags out of the new entry. */
export async function createAgentCopy(
  title: string,
  dsl: AgentDsl,
  source?: Pick<
    AgentFlow,
    'id' | 'description' | 'avatar' | 'canvas_type' | 'canvas_category'
  >,
) {
  const category = source?.canvas_category || AgentCanvasCategory.AGENT
  const response = await apiClient.post<ApiEnvelope<AgentFlow>>(
    '/agents',
    {
      title,
      permission: 'me',
      dsl,
      ...(source
        ? {
            description:
              typeof source.description === 'string'
                ? source.description
                : undefined,
            avatar: source.avatar,
            canvas_category: category,
            canvas_type: source.canvas_type || undefined,
          }
        : {}),
    },
    { baseURL: `${API_BASE_URL}/api`, withEnvelope: true },
  )
  const created = response?.data
  if (
    response?.retcode !== 0 ||
    typeof created?.id !== 'string' ||
    !/^[\w-]+$/.test(created.id) ||
    created.id === source?.id ||
    created.title !== title ||
    created.permission !== 'me' ||
    created.release !== false ||
    created.canvas_category !== category
  )
    throw new APIError(502, 'UNCONFIRMED_COPY', 'Unconfirmed agent copy')
  return created.id
}
