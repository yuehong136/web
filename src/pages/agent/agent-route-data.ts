import {
  agentDetailQueryOptions,
  agentVersionListQueryOptions,
} from '@/hooks/use-agent-query'
import { prime, type RoutePrefetch } from '@/lib/route-data'

/** The agent an `/agent/:id` page opens on its canvas, and its versions. */
export const agentCanvasData: RoutePrefetch = ({ params, queryClient }) => {
  if (!params.id) return
  prime(queryClient, agentDetailQueryOptions(params.id))
  prime(queryClient, agentVersionListQueryOptions(params.id))
}
