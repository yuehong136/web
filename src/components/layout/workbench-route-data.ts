import { joinedTeamsQueryOptions } from '@/hooks/use-team-request'
import { prime, type RoutePrefetch } from '@/lib/route-data'

/** What the workbench frame reads on every page: the team switcher's list. */
export const workbenchData: RoutePrefetch = ({ queryClient }) => {
  prime(queryClient, joinedTeamsQueryOptions())
}
