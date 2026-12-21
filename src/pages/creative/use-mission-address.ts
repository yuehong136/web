import { useEffect } from 'react'
import { useLocation, useNavigate, type Location } from 'react-router-dom'
import { useDesk, useSession } from './session'

function searchFor(search: string, id: string | null) {
  const params = new URLSearchParams(search)
  if (id) params.set('mission', id)
  else params.delete('mission')
  const value = params.toString()
  return value ? '?' + value : ''
}

// Allow only the editor's in-place removal after adoption. A change of
// project, branch or any other query value still needs the leave guard.
export function removedMission(from: Location, to: Location) {
  return (
    from.pathname === to.pathname &&
    from.hash === to.hash &&
    new URLSearchParams(from.search).has('mission') &&
    searchFor(from.search, null) === to.search
  )
}

// The visible Agent owns the receipt. The editor remains mounted during a
// merge preview, so it can clear the link when adopting or leaving the Agent.
export function useMissionAddress(id?: string | null) {
  const location = useLocation()
  const navigate = useNavigate()
  const { store, sharedBranch } = useSession()
  const active = useDesk((s) => s.orchestrating)
  useEffect(() => {
    if (sharedBranch || active !== store.getState().orchestrating) return
    if (active !== (id !== undefined)) return
    const current = new URLSearchParams(location.search)
    if (current.get('mission') === (id ?? null)) return
    void navigate(
      {
        pathname: location.pathname,
        search: searchFor(location.search, id ?? null),
        hash: location.hash,
      },
      { replace: true, preventScrollReset: true, state: location.state },
    )
  }, [active, id, location, navigate, sharedBranch, store])
}
