import { COMPILATION_GROUP } from '@/types/agent'
import { queryOptions, useQuery, keepPreviousData } from '@tanstack/react-query'
import { useParams } from 'react-router'
import { useAuthStore } from '@/stores/auth'
import { agentAPI } from '@/api/agent'
import { isOutage } from '@/lib/is-outage'
import { agentQueryKeys } from './agent-query-keys'
import {
  adaptAgentFlow,
  adaptAgentListResponse,
  adaptAgentSession,
  adaptAgentSessionList,
  adaptAgentTemplate,
  adaptAgentTraceItems,
  adaptAgentVersionSummaries,
  adaptAgentWebhookTrace,
} from '@/pages/agent/adapters'
import type {
  AgentInputFormSchema,
  AgentListParams,
  AgentSessionListParams,
  AgentSessionListResponse,
  AgentTemplate,
  AgentTraceItem,
  AgentVersionSummary,
  AgentWebhookTraceRequest,
} from '@/types/agent'

export { agentQueryKeys }

function useResolvedAgentId(id?: string) {
  const params = useParams<{ id: string }>()
  return id || params.id || ''
}

/** One agent, as its canvas reads it; shared with the page's route loader. */
export const agentDetailQueryOptions = (agentId: string) =>
  queryOptions({
    queryKey: agentQueryKeys.detail(agentId),
    queryFn: async () => {
      const agent = adaptAgentFlow(await agentAPI.fetchAgent(agentId))
      if (agent.id !== agentId) throw new Error('Unexpected agent detail ID')
      return agent
    },
  })

export const useFetchAgent = (id?: string) => {
  const agentId = useResolvedAgentId(id)

  const query = useQuery({
    ...agentDetailQueryOptions(agentId),
    enabled: Boolean(agentId),
  })

  const isInitialLoading = query.isPending || (query.isFetching && !query.data)
  // An editor with unsaved work must not close because a refresh failed.
  const agent = query.isError && !isOutage(query.error) ? undefined : query.data

  return {
    agent,
    data: agent,
    isLoading: isInitialLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

/**
 * One page of the agent list, with the hook's defaults applied. The hook and
 * the route loader that starts the request ahead of the page build it here,
 * so they share one cache entry.
 */
export const agentListQueryOptions = (params: AgentListParams = {}) => {
  const queryParams = {
    page: params.page ?? 1,
    page_size: params.page_size ?? 12,
    orderby: params.orderby ?? 'update_time',
    desc: params.desc ?? true,
    keywords: params.keywords || '',
    canvas_type: params.canvas_type,
    canvas_category: params.canvas_category,
    owner_ids: params.owner_ids,
    tags: params.tags,
  }
  return queryOptions({
    queryKey: agentQueryKeys.list(queryParams),
    queryFn: async () =>
      adaptAgentListResponse(await agentAPI.listAgents(queryParams)),
  })
}

export const useFetchAgentList = (params: AgentListParams = {}) => {
  const query = useQuery({
    ...agentListQueryOptions(params),
    // Keep the current page while the next page or search loads.
    placeholderData: keepPreviousData,
  })

  return {
    catalog: query.data?.canvas,
    agents:
      query.data?.canvas.filter((row) => row.type !== COMPILATION_GROUP) || [],
    data: query.data,
    total: query.data?.total || 0,
    /** Nothing to show yet (first load); see isFetching for refreshes. */
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export const useFetchAgentTags = (canvasCategory?: string) => {
  const query = useQuery({
    queryKey: agentQueryKeys.tags(canvasCategory),
    queryFn: () => agentAPI.listAgentTags(canvasCategory),
  })
  return { ...query, data: query.data || [] }
}

export const useFetchAgentListByPage = useFetchAgentList

export const useFetchAgentTemplates = () => {
  const query = useQuery({
    queryKey: agentQueryKeys.templates(),
    queryFn: async () =>
      (await agentAPI.fetchTemplates()).map(adaptAgentTemplate),
    placeholderData: () => [] satisfies AgentTemplate[],
  })

  return {
    data: query.data || [],
    isLoading: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export const useFetchPrompt = () => {
  const query = useQuery({
    queryKey: agentQueryKeys.prompts(),
    queryFn: async () => agentAPI.fetchPrompt(),
    placeholderData: () => ({}) satisfies Record<string, string>,
  })

  return {
    data: query.data || {},
    isLoading: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

/** An agent's versions; shared with the canvas page's route loader. */
export const agentVersionListQueryOptions = (agentId: string) =>
  queryOptions({
    queryKey: agentQueryKeys.versions(agentId),
    queryFn: async () =>
      adaptAgentVersionSummaries(await agentAPI.fetchVersions(agentId)),
  })

export const useFetchVersionList = (id?: string) => {
  const agentId = useResolvedAgentId(id)
  const query = useQuery({
    ...agentVersionListQueryOptions(agentId),
    enabled: Boolean(agentId),
    placeholderData: () => [] satisfies AgentVersionSummary[],
  })

  return {
    data: query.data || [],
    isLoading: query.isFetching,
    isError: query.isError,
    error: query.error,
  }
}

export const agentVersionQueryOptions = (
  agentId: string,
  versionId: string,
) => ({
  queryKey: agentQueryKeys.version(agentId, versionId),
  queryFn: () => agentAPI.fetchVersion(agentId, versionId),
})

export const useFetchVersion = (versionId?: string) => {
  const agentId = useResolvedAgentId()
  const query = useQuery({
    ...agentVersionQueryOptions(agentId, versionId || ''),
    enabled: Boolean(agentId && versionId),
    select: adaptAgentFlow,
  })

  return {
    data: query.data,
    isLoading: query.isFetching,
    isError: query.isError,
    error: query.error,
  }
}

export const useFetchAgentAvatar = (id?: string) => {
  const agentId = useResolvedAgentId(id)
  const query = useQuery({
    queryKey: agentQueryKeys.avatar(agentId),
    enabled: Boolean(agentId),
    queryFn: async () =>
      adaptAgentFlow(await agentAPI.fetchAgentAvatar(agentId)),
  })

  return {
    data: query.data,
    isLoading: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export const useFetchMessageTrace = (canvasId?: string, messageId?: string) => {
  const actor = useAuthStore((state) => state.user?.id)
  const query = useQuery({
    queryKey: [
      ...agentQueryKeys.trace(canvasId || '', messageId || ''),
      ...(actor ? [actor] : []),
    ],
    enabled: Boolean(canvasId) && Boolean(messageId),
    queryFn: async ({ signal }) => {
      // A tab that unmounts during this commit (including a StrictMode
      // remount) no longer needs the request. Do not start its HTTP call.
      await Promise.resolve()
      signal.throwIfAborted()
      return adaptAgentTraceItems(
        await agentAPI.fetchTrace(canvasId || '', messageId || '', signal),
      )
    },
    placeholderData: () => [] satisfies AgentTraceItem[],
  })

  return {
    data: query.data || [],
    /** Nothing has been read yet. */
    isPlaceholderData: query.isPlaceholderData,
    isLoading: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export const useFetchInputForm = (canvasId?: string, componentId?: string) => {
  const query = useQuery({
    queryKey: agentQueryKeys.inputForm(canvasId || '', componentId || ''),
    enabled: Boolean(canvasId) && Boolean(componentId),
    retry: false,
    queryFn: async () => agentAPI.inputForm(canvasId || '', componentId || ''),
    placeholderData: () => ({}) satisfies AgentInputFormSchema,
  })

  return {
    data: query.data || ({} as AgentInputFormSchema),
    refetch: query.refetch,
    isPlaceholderData: query.isPlaceholderData,
    isLoading: query.isFetching,
    isError: query.isError,
    error: query.error,
  }
}

export const useFetchAgentSessions = (
  canvasId?: string,
  params: AgentSessionListParams = {},
) => {
  const actor = useAuthStore((state) => state.user?.id)
  const resolvedCanvasId = useResolvedAgentId(canvasId)
  const queryParams: AgentSessionListParams = {
    page: params.page ?? 1,
    page_size: params.page_size ?? 12,
    orderby: params.orderby ?? 'update_time',
    desc: params.desc ?? true,
    keywords: params.keywords || '',
    from_date: params.from_date || '',
    to_date: params.to_date || '',
    id: params.id,
    user_id: params.user_id,
    dsl: params.dsl,
  }
  const query = useQuery({
    queryKey: [
      ...agentQueryKeys.sessions(resolvedCanvasId, queryParams),
      ...(actor ? [actor] : []),
    ],
    enabled: Boolean(resolvedCanvasId),
    queryFn: async () =>
      adaptAgentSessionList(
        await agentAPI.fetchSessions(resolvedCanvasId, queryParams),
      ),
    placeholderData: () =>
      ({
        sessions: [],
        total: 0,
      }) satisfies AgentSessionListResponse,
  })

  return {
    data: query.data || { sessions: [], total: 0 },
    isLoading: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export const useFetchAgentSession = (canvasId?: string, sessionId?: string) => {
  const resolvedCanvasId = useResolvedAgentId(canvasId)
  const actor = useAuthStore((state) => state.user?.id)
  const query = useQuery({
    queryKey: [
      ...agentQueryKeys.session(resolvedCanvasId, sessionId || ''),
      ...(actor ? [actor] : []),
    ],
    enabled: Boolean(resolvedCanvasId) && Boolean(sessionId),
    queryFn: async () =>
      adaptAgentSession(
        await agentAPI.fetchSession(resolvedCanvasId, sessionId || ''),
      ),
  })

  return {
    data: query.data,
    isLoading: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export const useFetchFlowSSE = (id?: string) => {
  const agentId = useResolvedAgentId(id)
  const query = useQuery({
    queryKey: agentQueryKeys.sse(agentId),
    enabled: Boolean(agentId),
    queryFn: async () => adaptAgentFlow(await agentAPI.fetchCanvasSSE(agentId)),
  })

  return {
    data: query.data,
    isLoading: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export const useFetchWebhookTrace = (
  canvasId?: string,
  params: AgentWebhookTraceRequest = {},
  enabled = false,
) => {
  const resolvedCanvasId = useResolvedAgentId(canvasId)
  const query = useQuery({
    queryKey: agentQueryKeys.webhookTrace(resolvedCanvasId, params),
    enabled: Boolean(resolvedCanvasId) && enabled,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async () =>
      adaptAgentWebhookTrace(
        await agentAPI.fetchWebhookTrace(resolvedCanvasId, params),
      ),
  })

  return {
    data: query.data,
    isLoading: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export { useFetchExternalAgentInputs } from './use-agent-share-inputs'
