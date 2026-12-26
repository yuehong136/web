import { createRecents } from '@/stores/recents'
import { Operator } from '../../constant'

const known = new Set<string>(Object.values(Operator))

/** Operator types picked last: enough to be useful, few enough to keep the
 * first group in view. */
export const recentOperators = createRecents<Operator>({
  name: 'agent-recent-operators',
  limit: 4,
  accepts: (id) => known.has(id),
})
