import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/auth'
import { useFetchAgent } from '@/hooks/use-agent-query'
import { isOwnAgent } from '../../agent-identity'
import { agentAPI } from '@/api/agent'
import { agentQueryKeys } from '@/hooks/agent-query-keys'
import {
  adaptAgentSessionList,
  extractSessionStatus,
} from '@/pages/agent/adapters'
import type { AgentSession } from '@/types/agent'
import { DEFAULT_AGENT_LOG_PAGE_SIZE } from '../constants'
import {
  AgentLogStatus,
  type AgentLogParamPatch,
  type AgentLogParams,
  type AgentLogServerParams,
} from '../types'

function readPositiveInteger(value: string | null, fallback: number): number {
  const parsed = Number.parseInt(value || '', 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function readStatus(value: string | null): AgentLogStatus {
  return Object.values(AgentLogStatus).includes(value as AgentLogStatus)
    ? (value as AgentLogStatus)
    : AgentLogStatus.ALL
}

export function readAgentLogParams(
  searchParams: URLSearchParams,
): AgentLogParams {
  return {
    canvas: searchParams.get('canvas') || undefined,
    sessionId: searchParams.get('sessionId') || undefined,
    status: readStatus(searchParams.get('status')),
    source: searchParams.get('source') || undefined,
    from: searchParams.get('from') || undefined,
    to: searchParams.get('to') || undefined,
    user: searchParams.get('user') || undefined,
    keywords: searchParams.get('keywords') || undefined,
    page: readPositiveInteger(searchParams.get('page'), 1),
    pageSize: readPositiveInteger(
      searchParams.get('pageSize'),
      DEFAULT_AGENT_LOG_PAGE_SIZE,
    ),
  }
}

export function buildAgentSessionServerParams(
  params: AgentLogParams,
): AgentLogServerParams {
  return {
    page: params.page,
    page_size: params.pageSize,
    keywords: params.keywords || '',
    from_date: params.from || '',
    to_date: params.to || '',
    orderby: 'update_time',
    desc: true,
  }
}

export function buildNextAgentLogSearchParams(
  current: URLSearchParams,
  patch: AgentLogParamPatch,
): URLSearchParams {
  const next = new URLSearchParams(current)
  const shouldResetPage = Object.keys(patch).some(
    (key) => key !== 'page' && key !== 'sessionId',
  )

  Object.entries(patch).forEach(([key, value]) => {
    if (
      value === undefined ||
      value === null ||
      value === '' ||
      value === AgentLogStatus.ALL
    ) {
      next.delete(key)
      return
    }
    next.set(key, String(value))
  })

  if (patch.canvas !== undefined || shouldResetPage) {
    next.delete('sessionId')
  }
  if (shouldResetPage && patch.page === undefined) {
    next.set('page', '1')
  }

  return next
}

export function extractAgentLogStatus(session: AgentSession): AgentLogStatus {
  const rawStatus = String(
    session.status ?? session.runtime_status ?? session.state ?? '',
  ).toLowerCase()

  if (/(running|run|pending|processing)/.test(rawStatus)) {
    return AgentLogStatus.RUN
  }
  if (/(warn|warning|interrupted|unknown)/.test(rawStatus)) {
    return AgentLogStatus.WARN
  }
  if (/(error|failed|fail|err)/.test(rawStatus)) {
    return AgentLogStatus.ERR
  }
  if (/(success|succeed|done|completed|ok)/.test(rawStatus)) {
    return AgentLogStatus.OK
  }

  const adapterStatus = extractSessionStatus(session)
  if (adapterStatus === 'error') {
    return AgentLogStatus.ERR
  }
  if (adapterStatus === 'success') {
    return AgentLogStatus.OK
  }
  return AgentLogStatus.WARN
}

export function filterAgentLogSessions(
  sessions: AgentSession[],
  params: Pick<AgentLogParams, 'status' | 'source'>,
): AgentSession[] {
  return sessions.filter((session) => {
    const statusMatches =
      params.status === AgentLogStatus.ALL ||
      extractAgentLogStatus(session) === params.status
    const sourceMatches =
      !params.source ||
      params.source === 'all' ||
      session.source === params.source

    return statusMatches && sourceMatches
  })
}

export async function fetchMatchingAgentLogs(
  canvasId: string,
  params: AgentLogParams,
) {
  const response = await agentAPI.fetchSessions(
    canvasId,
    buildAgentSessionServerParams(params),
    { allPages: true },
  )
  if (response.sessions.some((row) => !Array.isArray(row.messages))) {
    throw new Error('Missing session messages')
  }
  const rows = adaptAgentSessionList(response).sessions.filter(
    (row) => !params.user || row.exp_user_id === params.user,
  )
  return filterAgentLogSessions(rows, params)
}

export function pageAgentLogs(
  sessions: AgentSession[],
  params: Pick<AgentLogParams, 'page' | 'pageSize'>,
) {
  const offset = (params.page - 1) * params.pageSize
  return {
    sessions: sessions.slice(offset, offset + params.pageSize),
    total: sessions.length,
  }
}

export function hasLocalLogFilters(params: AgentLogParams) {
  return Boolean(
    params.user ||
    params.status !== AgentLogStatus.ALL ||
    (params.source && params.source !== 'all'),
  )
}

export function useAgentLogList() {
  const [searchParams, setSearchParams] = useSearchParams()
  const actor = useAuthStore((state) => state.user?.id)
  const agentQuery = useFetchAgent(searchParams.get('canvas') || undefined)
  const owner = agentQuery.agent && isOwnAgent(agentQuery.agent, actor)
  const params = useMemo(() => {
    const requested = readAgentLogParams(searchParams)
    return owner
      ? requested
      : {
          ...requested,
          user: undefined,
          status: AgentLogStatus.ALL,
          source: undefined,
        }
  }, [searchParams, owner])
  const local = hasLocalLogFilters(params)
  const serverParams = useMemo(
    () => buildAgentSessionServerParams(params),
    [params],
  )
  const canvasId = params.canvas ?? ''
  const query = useQuery({
    queryKey: local
      ? [
          ...agentQueryKeys.sessionsByCanvas(canvasId),
          'log-matches',
          actor,
          owner,
          params.user,
          params.keywords,
          params.from,
          params.to,
          params.status,
          params.source,
        ]
      : [...agentQueryKeys.sessions(canvasId, serverParams), actor, owner],
    enabled: Boolean(canvasId && actor && owner !== undefined),
    queryFn: async () => {
      if (local) {
        const sessions = await fetchMatchingAgentLogs(canvasId, params)
        return { sessions, total: sessions.length }
      }
      return adaptAgentSessionList(
        await agentAPI.fetchSessions(canvasId, serverParams),
      )
    },
  })
  const page = useMemo(() => {
    if (owner === undefined || !query.data || query.isError)
      return { sessions: [], total: 0 }
    return local ? pageAgentLogs(query.data.sessions, params) : query.data
  }, [params, query.data, query.isError, local, owner])
  const sessions = page.sessions

  const setParams = useCallback(
    (patch: AgentLogParamPatch) => {
      setSearchParams((current) =>
        buildNextAgentLogSearchParams(current, patch),
      )
    },
    [setSearchParams],
  )

  return {
    canExport: owner === true,
    agentQuery,
    actor,
    params,
    setParams,
    query: {
      isLoading: query.isFetching || agentQuery.isLoading,
      isError: query.isError || agentQuery.isError,
      error: query.error,
      refetch: query.refetch,
    },
    serverParams,
    sessions,
    total: page.total,
    isStatusFiltered: local,
  }
}
