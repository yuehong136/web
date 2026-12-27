import { useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  agentQueryKeys,
  useFetchAgent as useFetchAgentQuery,
} from '@/hooks/use-agent-query'
import { resolveLocalizedText } from '@/lib/agent-entry'
import type { AgentFlow, AgentGlobalVariable } from '@/types/agent'
import useGraphStore from '../store'
import { serializeGraphToDsl } from '../operators'

type Variables = Record<string, AgentGlobalVariable>

export type BuildDslDataOptions = {
  /** Makes the new variables from those of then. */
  globalVariables?: (current: Variables) => Variables
}

export const useBuildDslData = () => {
  const queryClient = useQueryClient()
  const { data: agent } = useFetchAgentQuery()

  const buildDslData = useCallback(
    (options?: BuildDslDataOptions) => {
      // Read when called: every caller saves or exports the graph as it is now.
      const { nodes, edges } = useGraphStore.getState()
      // The same goes for the variables: a save that waited for another one
      // must not put back what that one replaced.
      const saved =
        agent &&
        queryClient.getQueryData<AgentFlow>(agentQueryKeys.detail(agent.id))
      const baseDsl = (saved ?? agent)?.dsl
      return serializeGraphToDsl({
        graph: { nodes, edges },
        baseDsl,
        globalVariables: options?.globalVariables?.(baseDsl?.variables ?? {}),
      })
    },
    [agent, queryClient],
  )

  /** Called when a save is asked for; gives the name to send when it is its
   * turn. One that nobody typed is the name the agent has by then. */
  const nameInTurn = useCallback(
    (id: string, title: string) => {
      const now = () =>
        resolveLocalizedText(
          queryClient.getQueryData<AgentFlow>(agentQueryKeys.detail(id))?.title,
        )
      const known = now()
      return () => (title === known ? now() : title)
    },
    [queryClient],
  )

  return { buildDslData, nameInTurn }
}
