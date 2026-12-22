import { useEffect } from 'react'
import { useLocation, useNavigate, type Location } from 'react-router-dom'
import { studioId } from '@/api/creative-document'
import { useDesk, useSession } from './session'

export type Transfer = {
  series: string
  edition: string
  base: string
  target: string
}
export type Incoming = Transfer & { frame: number }

export function requestedSkill(params: URLSearchParams): Transfer | undefined {
  if (['team', 'review', 'mission', 'render'].some((k) => params.has(k))) return
  const read = (name: string) =>
    params.getAll(name).length === 1
      ? studioId.safeParse(params.get(name)).data
      : undefined
  const series = read('series'),
    edition = read('transfer'),
    base = read('base'),
    target = read('target')
  if (series && edition && base && target && read('branch'))
    return { series, edition, base, target }
  return undefined
}

function withoutTransfer(search: string, incoming?: Incoming) {
  const params = new URLSearchParams(search)
  const read = requestedSkill(params)
  if (
    !incoming ||
    !read ||
    read.edition !== incoming.edition ||
    read.series !== incoming.series ||
    read.target !== incoming.target ||
    read.base !== incoming.base
  )
    return
  for (const key of ['transfer', 'series', 'target', 'base']) params.delete(key)
  return '?' + params.toString()
}

// Only allow an in-place cleanup for the transfer that was actually opened.
export function removedTransfer(
  from: Location,
  to: Location,
  incoming?: Incoming,
) {
  return (
    from.pathname === to.pathname &&
    from.hash === to.hash &&
    withoutTransfer(from.search, incoming) === to.search
  )
}

export function useTransferAddress() {
  const { start, sharedBranch, store } = useSession()
  const active = useDesk((s) => s.directing)
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    if (
      !start?.transfer ||
      active ||
      sharedBranch ||
      store.getState().directing
    )
      return
    const search = withoutTransfer(location.search, start.transfer)
    if (search)
      void navigate(
        { pathname: location.pathname, search, hash: location.hash },
        { replace: true, preventScrollReset: true, state: location.state },
      )
  }, [start, active, location, sharedBranch, store, navigate])
}
