import { searchDetailQueryOptions } from '@/hooks/use-search-request'
import { prime, type RoutePrefetch } from '@/lib/route-data'

/** The search app a `/search/:id` page opens. */
export const searchDetailData: RoutePrefetch = ({ params, queryClient }) => {
  if (params.id) prime(queryClient, searchDetailQueryOptions(params.id))
}
