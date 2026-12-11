import { agentListQueryOptions } from '@/hooks/use-agent-query'
import { prime, type RoutePrefetch } from '@/lib/route-data'

/** The agent list's page size until the user picks another. */
export const AGENTS_PAGE_SIZE = 12

/** The agent list as the page first asks for it: page one, no filters. */
export const agentsData: RoutePrefetch = ({ queryClient }) => {
  prime(
    queryClient,
    agentListQueryOptions({
      page: 1,
      page_size: AGENTS_PAGE_SIZE,
      keywords: '',
      tags: [],
    }),
  )
}
