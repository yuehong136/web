import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { agentAPI } from '@/api/agent'
import { adaptAgentShareSummary } from '@/pages/agent/adapters/share'
import type { AgentExternalInputs } from '@/types/agent'
import { agentQueryKeys } from './agent-query-keys'

/**
 * What a shared agent asks of its visitor. A module of its own: the shared
 * page and the widget load it without the rest of the agent hooks, which bring
 * the canvas adapters and their graph library.
 */
export const useFetchExternalAgentInputs = (
  canvasId?: string,
  betaToken?: string,
) => {
  const params = useParams<{ id: string }>()
  const resolvedCanvasId = canvasId || params.id || ''
  const query = useQuery({
    queryKey: agentQueryKeys.externalInputs(resolvedCanvasId, betaToken),
    enabled: Boolean(resolvedCanvasId) && Boolean(betaToken),
    retry: false,
    queryFn: async () =>
      adaptAgentShareSummary(
        await agentAPI.fetchExternalAgentInputs(
          resolvedCanvasId,
          betaToken || '',
        ),
      ),
    placeholderData: () =>
      ({
        title: 'Agent Share',
        mode: 'conversation',
        inputs: {},
      }) satisfies AgentExternalInputs,
  })

  return {
    data: query.data || ({} as AgentExternalInputs),
    isLoading: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}
