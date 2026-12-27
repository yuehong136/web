import { useEffect, useEffectEvent, useRef } from 'react'
import { useBlocker } from 'react-router-dom'
import { ROUTES } from '@/constants'
import { createTabGuard } from '@/lib/tab-guard'

interface LeaveGuardOptions {
  /** Also hold a change of the query alone, for an editor that is opened by it. */
  holdQuery?: boolean
}

/**
 * Holds navigation, and closing the tab, while there is unsaved work. Pass a
 * function to have it asked at that moment instead of rendering on every edit.
 * Signing in again is never held. The router supports a single guard at a time.
 */
export function useLeaveGuard(
  unsaved: boolean | (() => boolean),
  { holdQuery = false }: LeaveGuardOptions = {},
) {
  const isUnsaved = () => (typeof unsaved === 'function' ? unsaved() : unsaved)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      nextLocation.pathname !== ROUTES.LOGIN &&
      (holdQuery || nextLocation.pathname !== currentLocation.pathname) &&
      isUnsaved(),
  )

  const isUnsavedNow = useEffectEvent(isUnsaved)
  const watching = unsaved !== false
  useEffect(() => {
    if (!watching) return
    const askBeforeClosing = createTabGuard(() => isUnsavedNow())
    askBeforeClosing(true)
    return () => askBeforeClosing(false)
  }, [watching])

  // The router takes one answer and throws at another. The second click of a
  // double click, or a dialog that closes, can give it before the next render.
  const answered = useRef<typeof blocker>(null)
  const answer = (how: 'proceed' | 'reset') => {
    if (answered.current === blocker) return
    answered.current = blocker
    blocker[how]?.()
  }

  return {
    held: blocker.state === 'blocked',
    stay: () => answer('reset'),
    leave: () => answer('proceed'),
  }
}
