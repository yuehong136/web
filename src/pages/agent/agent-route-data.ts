import {
  agentDetailQueryOptions,
  agentVersionListQueryOptions,
} from '@/hooks/use-agent-query'
import { prime, type RoutePrefetch } from '@/lib/route-data'

/** The agent an `/agent/:id` page opens on its canvas, and its versions. */
export const agentCanvasData: RoutePrefetch = ({ params, queryClient }) => {
  if (!params.id) return
  // The canvas saves the whole graph it was opened with, so a copy from an
  // earlier visit is never the last word: it could undo what was saved since.
  prime(queryClient, { ...agentDetailQueryOptions(params.id), staleTime: 0 })
  prime(queryClient, agentVersionListQueryOptions(params.id))
}
