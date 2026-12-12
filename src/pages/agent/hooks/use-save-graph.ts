import { useCallback } from 'react'
import { useBuildDslData, type BuildDslDataOptions } from './use-build-dsl'
import type { RAGFlowNodeType } from '../types'
import { toast } from '@/lib/toast'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useSetAgent } from '@/hooks/use-agent-mutation'

import type { HydratedGraph } from './use-fetch-data'
import useGraphStore from '../store'

export const useSaveGraph = (
  agentId?: string,
  showMessage: boolean = true,
  hydratedRef?: HydratedGraph,
) => {
  const { buildDslData } = useBuildDslData()
  const { setAgent, isLoading } = useSetAgent({
    showToast: showMessage,
    errorFeedback: showMessage
      ? MutationErrorFeedback.Local
      : MutationErrorFeedback.Silent,
  })

  const saveGraph = useCallback(
    async (
      title: string,
      currentNodes?: RAGFlowNodeType[],
      options?: {
        release?: boolean
      } & BuildDslDataOptions,
    ) => {
      if (!agentId) {
        if (showMessage) {
          toast.error('Agent ID is required')
        }
        return null
      }

      try {
        const { nodes, edges } = useGraphStore.getState()
        if (hydratedRef && hydratedRef.current?.id !== agentId) return null
        const dsl = buildDslData(currentNodes, {
          globalVariables: options?.globalVariables,
        })

        const result = await setAgent({
          id: agentId,
          title,
          dsl,
          ...(options?.release !== undefined
            ? { release: options.release }
            : {}),
        })

        if (result && hydratedRef?.current?.id === agentId) {
          hydratedRef.current = {
            id: agentId,
            nodes: currentNodes ?? nodes,
            edges,
          }
        }
        return result
      } catch {
        return null
      }
    },
    [agentId, buildDslData, setAgent, showMessage, hydratedRef],
  )

  return { saveGraph, buildDslData, loading: isLoading }
}
