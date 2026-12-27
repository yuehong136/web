import { useId } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { agentAPI } from '@/api/agent'
import { adaptAgentShareSummary } from '@/pages/agent/adapters/share'
import type { AgentShareSummary } from '@/types/agent'
import { agentQueryKeys } from './agent-query-keys'

const emptyShare: AgentShareSummary = {
  title: '',
  mode: 'conversation',
  inputs: {},
}

/**
 * What a shared agent asks of its visitor. A module of its own: the shared
 * page and the widget load it without the rest of the agent hooks, which bring
 * the canvas adapters and their graph library.
 */
export const useFetchExternalAgentInputs = (
  canvasId?: string,
  betaToken?: string,
  /** What the published version asks, not the canvas as it stands. */
  release = false,
) => {
  const params = useParams<{ id: string }>()
  const resolvedCanvasId = canvasId || params.id || ''
  // Share and widget remount the visitor session on every access change.
  const visit = useId()
  const query = useQuery({
    queryKey: agentQueryKeys.externalInputs(resolvedCanvasId, visit),
    gcTime: 0,
    enabled: Boolean(resolvedCanvasId) && Boolean(betaToken),
    retry: false,
    queryFn: async () =>
      adaptAgentShareSummary(
        await agentAPI.fetchExternalAgentInputs(
          resolvedCanvasId,
          betaToken || '',
          release,
        ),
      ),
  })

  return {
    data: query.isSuccess ? query.data : emptyShare,
    ready: query.isSuccess,
    isLoading: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}
