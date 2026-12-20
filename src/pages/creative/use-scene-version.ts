import { useQuery } from '@tanstack/react-query'
import { creative } from '@/api/creative'
import { useDesk, useSession } from './session'

// Reviews, task receipts and voice auditions all refer to an immutable cut.
// Keep this query distinct from the in-progress document on the desk.
export function useSceneVersion(id: string, enabled = true) {
  const { owner, pid } = useSession()
  const base = useDesk((state) => state.base)
  const current = base.id === id
  const past = useQuery({
    queryKey: ['creative', owner, pid, 'scene-version', id],
    queryFn: ({ signal }) => creative.revision(pid, id, signal),
    enabled: enabled && !current,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  })
  return { past, current, revision: current ? base : past.data }
}
