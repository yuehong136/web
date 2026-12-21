import { useEffect, useLayoutEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useParams } from 'react-router-dom'
import { Clapperboard, Link2Off } from 'lucide-react'
import { APIError } from '@/api/client'
import { newId } from '@/api/creative'
import { studioId } from '@/api/creative-document'
import { guestReview, type Guest, type GuestRoom } from '@/api/creative-reviews'
import { teamKeys } from '@/api/creative-team'
import { Button } from '@/components/ui/button'
import { dateTime, useText } from './common'
import { ScreeningShell, ScreeningSpace, ReviewState } from './screening-space'
import { createScreen } from './screening-model'
import './library.css'

function Ended({ retry }: { retry?: () => void }) {
  const tx = useText()
  return (
    <div className="rv-vacant">
      <Link2Off />
      <strong>{tx('rvUnavailable')}</strong>
      <p>{tx(retry ? 'fail' : 'rvExpired')}</p>
      {retry && (
        <Button size="sm" variant="outline" onClick={retry}>
          {tx('rvReconnect')}
        </Button>
      )}
    </div>
  )
}
function Visit({
  access,
  room,
  sync,
  session,
}: {
  access: Guest
  room: GuestRoom
  sync: () => Promise<unknown>
  session: string
}) {
  const tx = useText()
  const [store] = useState(() => createScreen(room.frames))
  const [expired, end] = useState(false)
  const deadline = Date.parse(room.expires_at)
  useEffect(() => {
    const timer = setTimeout(
      () => end(true),
      Math.max(0, deadline - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [deadline])
  if (expired || !Number.isFinite(deadline)) return <Ended />
  return (
    <>
      <header className="rv-head">
        <div className="rv-brand">
          <Clapperboard />
          <span>{tx('brand')}</span>
        </div>
        <div className="rv-title">
          <h2>{room.title}</h2>
          <small>
            {room.alias} ·{' '}
            {tx('rvExpires', { date: dateTime(room.expires_at) })}
          </small>
        </div>
        <ReviewState state={room.state} />
        <div className="rv-guest-detail">
          {tx('rvGuestDesk')} · {room.width} × {room.height}
        </div>
      </header>
      <ScreeningSpace
        store={store}
        screen={room}
        guest
        edit={room.feedback && ['changes', 'open'].includes(room.state)}
        primary={{
          key: [...teamKeys.visitor(access.link, session), 'media'],
          load: (signal) => guestReview.media(access, room.kind, signal),
        }}
        add={(body, key) => guestReview.add(access, body, key)}
        sync={sync}
        note={<p className="rv-tip">{tx('rvRestricted')}</p>}
      />
    </>
  )
}
function Viewer({ access }: { access: Guest }) {
  const [session] = useState(newId)
  const cache = useQueryClient()
  const key = teamKeys.visitor(access.link, session)
  const view = useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      guestReview.room(access, signal, cache.getQueryData<GuestRoom>(key)),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: 'always',
    refetchInterval: (q) => (q.state.error ? false : 6000),
  })
  const tx = useText()
  if (view.error) {
    const gone =
      view.error instanceof APIError &&
      [401, 403, 404, 410].includes(view.error.status)
    return <Ended retry={gone ? undefined : () => void view.refetch()} />
  }
  if (!view.data)
    return <output className="rv-loading">{tx('rvWaiting')}</output>
  return (
    <Visit
      access={access}
      session={session}
      room={view.data}
      sync={view.refetch}
    />
  )
}
function Invite({ link, fragment }: { link: string; fragment: string }) {
  const [access] = useState(() => ({ link, secret: fragment.slice(1) }))
  useLayoutEffect(() => {
    if (window.location.hash)
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname,
      )
  }, [])
  return (
    <div className="rv-guest">
      <ScreeningShell>
        {studioId.safeParse(link).success &&
        /^[a-f0-9]{64}$/.test(access.secret) ? (
          <Viewer access={access} />
        ) : (
          <Ended />
        )}
      </ScreeningShell>
    </div>
  )
}
export function ScreeningGuest() {
  const { link = '' } = useParams()
  const location = useLocation()
  return <Invite key={location.key} link={link} fragment={location.hash} />
}
