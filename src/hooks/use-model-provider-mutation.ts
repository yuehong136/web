// Home reads model defaults on first paint. Keep the gateway and other
// mutation-only dependencies out of the provider query module.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/api/client'
import { modelProviderKeys } from '@/hooks/use-model-provider-request'
import { modelGatewayKeys } from '@/hooks/use-model-gateway-request'
import { llmKeys } from '@/hooks/use-llm-request'
import { teamKeys } from '@/hooks/use-team-request'
import { skillKeys, skillCoreKeys } from '@/hooks/skill-query-keys'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'

/** Guard every continuation, including invalidation, against a changed account. */
export function useModelProviderMutation<T = unknown>() {
  const client = useQueryClient()
  return useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (operation: (isCurrent: () => boolean) => Promise<T>) => {
      const isCurrent = apiClient.captureOwner()
      try {
        const result = await operation(isCurrent)
        if (!isCurrent())
          throw new DOMException('Request superseded', 'AbortError')
        return result
      } finally {
        if (isCurrent())
          await Promise.all(
            [
              modelProviderKeys.all,
              modelGatewayKeys.catalog(),
              modelGatewayKeys.overviews(),
              llmKeys.all,
              teamKeys.tenantInfo(),
              skillKeys.models(),
              skillCoreKeys.models(),
            ].map((queryKey) => client.invalidateQueries({ queryKey })),
          )
      }
    },
  })
}
