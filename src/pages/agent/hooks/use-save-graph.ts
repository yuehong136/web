import { useCallback } from 'react'
import { useBuildDslData, type BuildDslDataOptions } from './use-build-dsl'
import type { RAGFlowNodeType } from '../types'
import { toast } from '@/lib/toast'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useSetAgent } from '@/hooks/use-agent-mutation'
import { saveDraft } from '../draft'

export const useSaveGraph = (agentId?: string, showMessage: boolean = true) => {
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

      return saveDraft(
        { id: agentId, title, nodes: currentNodes },
        // Built when it is this save's turn, so it sends the graph of then.
        async () =>
          setAgent({
            id: agentId,
            title,
            dsl: buildDslData(currentNodes, {
              globalVariables: options?.globalVariables,
            }),
            ...(options?.release !== undefined
              ? { release: options.release }
              : {}),
          }),
      )
    },
    [agentId, buildDslData, setAgent, showMessage],
  )

  return { saveGraph, buildDslData, loading: isLoading }
}
