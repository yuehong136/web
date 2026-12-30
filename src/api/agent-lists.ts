import { API_BASE_URL } from '@/constants'
import type {
  AgentListParams,
  AgentListResponse,
  AgentSession,
  AgentSessionListParams,
  AgentSessionListResponse,
} from '@/types/agent'
import { apiClient } from './client'
import { APIError, type ApiEnvelope } from './client-types'
import { collectListWindow, isLargeListWindow } from './list-pagination'

const restBase = { baseURL: `${API_BASE_URL}/api` }

function checkedPage<T extends { total: number }>(result: T, key: keyof T): T {
  const rows = result?.[key]
  if (
    !Array.isArray(rows) ||
    !Number.isSafeInteger(result.total) ||
    result.total < rows.length ||
    rows.some(
      (row) =>
        !row ||
        typeof row.id !== 'string' ||
        !row.id.trim() ||
        (key === 'sessions' &&
          ('message' in row ||
            (row.name !== undefined &&
              row.name !== null &&
              typeof row.name !== 'string') ||
            ('messages' in row
              ? !Array.isArray(row.messages)
              : !('name' in row) ||
                Object.keys(row).some(
                  (key) => key !== 'id' && key !== 'name',
                )))),
    )
  ) {
    throw new APIError(
      502,
      'INVALID_LIST_RESPONSE',
      'Invalid Agent list response',
    )
  }
  return result
}

export async function listAgents(
  params: AgentListParams = {},
): Promise<AgentListResponse> {
  if (isLargeListWindow(params))
    return collectListWindow(
      params,
      (page) => listAgents({ ...params, ...page }),
      'canvas',
    )
  const query: Record<string, string | number | boolean> = {}

  if (params.page !== undefined) query.page = params.page
  if (params.page_size !== undefined) query.page_size = params.page_size
  if (params.orderby) query.orderby = params.orderby
  if (params.desc !== undefined) query.desc = params.desc
  if (params.keywords) query.keywords = params.keywords
  if (params.canvas_category) query.canvas_category = params.canvas_category
  if (params.canvas_type) query.canvas_type = params.canvas_type

  if (params.owner_ids?.length) query.owner_ids = params.owner_ids.join(',')
  if (params.tags?.length) query.tags = params.tags.join(',')

  const result = await apiClient.get<AgentListResponse>('/agents', {
    ...restBase,
    params: query,
  })
  return checkedPage(result, 'canvas')
}

export function buildAgentSessionListQuery(
  params: AgentSessionListParams = {},
) {
  const query: Record<string, string | number | boolean> = {}

  if (params.page !== undefined) query.page = params.page
  if (params.page_size !== undefined) query.page_size = params.page_size
  if (params.keywords) query.keywords = params.keywords
  // The session table shows server-local dates. Keep calendar days free of UTC conversion.
  const calendarDay = /^\d{4}-\d{2}-\d{2}$/
  if (params.from_date)
    query.from_date = params.from_date.replace(calendarDay, '$& 00:00:00')
  if (params.to_date)
    query.to_date = params.to_date.replace(calendarDay, '$& 23:59:59')
  if (params.orderby) query.orderby = params.orderby
  if (params.desc !== undefined) query.desc = params.desc
  if (params.id) query.id = params.id
  if (params.user_id) query.user_id = params.user_id
  if (params.dsl !== undefined) query.dsl = params.dsl

  return query
}

export async function fetchSessions(
  canvasId: string,
  params: AgentSessionListParams = {},
  options?: { allPages?: boolean },
): Promise<AgentSessionListResponse> {
  const load = async (page: AgentSessionListParams) => {
    const result = await apiClient.get<ApiEnvelope<AgentSession[]>>(
      `/agents/${encodeURIComponent(canvasId)}/sessions`,
      {
        ...restBase,
        withEnvelope: true,
        params: buildAgentSessionListQuery({ ...params, ...page }),
      },
    )
    if (typeof result?.total !== 'number')
      throw new APIError(
        502,
        'INVALID_LIST_RESPONSE',
        'Invalid Agent session total',
      )
    return checkedPage(
      { sessions: result.data, total: result.total },
      'sessions',
    )
  }
  if (options?.allPages || isLargeListWindow(params)) {
    return collectListWindow(
      options?.allPages ? null : params,
      load,
      'sessions',
    )
  }
  return load(params)
}
