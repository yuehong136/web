import { useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  agentQueryKeys,
  useFetchAgent as useFetchAgentQuery,
} from '@/hooks/use-agent-query'
import type { AgentFlow, AgentGlobalVariable } from '@/types/agent'
import type { RAGFlowNodeType } from '../types'
import useGraphStore from '../store'
import { serializeGraphToDsl } from '../operators'

export type BuildDslDataOptions = {
  globalVariables?: Record<string, AgentGlobalVariable>
}

export const useBuildDslData = () => {
  const queryClient = useQueryClient()
  const { data: agent } = useFetchAgentQuery()

  const buildDslData = useCallback(
    (currentNodes?: RAGFlowNodeType[], options?: BuildDslDataOptions) => {
      // Read when called: every caller saves or exports the graph as it is now.
      const { nodes, edges } = useGraphStore.getState()
      // The same goes for the variables: a save that waited for another one
      // must not put back what that one replaced.
      const saved =
        agent &&
        queryClient.getQueryData<AgentFlow>(agentQueryKeys.detail(agent.id))
      return serializeGraphToDsl({
        graph: {
          nodes: currentNodes ?? nodes,
          edges,
        },
        baseDsl: (saved ?? agent)?.dsl,
        globalVariables: options?.globalVariables,
      })
    },
    [agent, queryClient],
  )

  return { buildDslData }
}
