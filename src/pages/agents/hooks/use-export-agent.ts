import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { agentDetailQueryOptions } from '@/hooks/use-agent-query'
import { downloadFlowJson } from '@/lib/agent'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { toast } from '@/lib/toast'
import type { AgentFlow } from '@/types/agent'

/** Saves an agent as a file. The list has no canvases, so it is read first. */
export function useExportAgent() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { mutate } = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async ({ id }: AgentFlow) =>
      downloadFlowJson(
        await queryClient.fetchQuery({
          ...agentDetailQueryOptions(id),
          staleTime: 0,
        }),
      ),
    onError: () => toast.error(t('agents.exportFailed')),
  })
  return mutate
}
