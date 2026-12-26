import { agentDetailQueryOptions } from '@/hooks/use-agent-query'
import {
  runListOptions,
  runOwner,
  runTargetOptions,
} from '@/hooks/use-run-target'
import { prime, type RoutePrefetch } from '@/lib/route-data'
import { useAuthStore } from '@/stores/auth'

/** The agent, whether it can run, and the runs that were started before. */
export const agentRunsData: RoutePrefetch = ({ params, queryClient }) => {
  if (!params.id) return
  const owner = runOwner(useAuthStore.getState())
  prime(queryClient, agentDetailQueryOptions(params.id))
  prime(queryClient, runTargetOptions(owner, params.id))
  void queryClient.infiniteQuery(runListOptions(owner, params.id)).catch(() => {
    // The list's own hook owns request errors.
  })
}
