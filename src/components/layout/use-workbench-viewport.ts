import { useCallback, useSyncExternalStore } from 'react'

function useMediaMatch(query: string) {
  const subscribe = useCallback(
    (listener: () => void) => {
      if (typeof window.matchMedia !== 'function') return () => {}
      const media = window.matchMedia(query)
      media.addEventListener('change', listener)
      return () => media.removeEventListener('change', listener)
    },
    [query],
  )
  const read = useCallback(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(query).matches,
    [query],
  )
  return useSyncExternalStore(subscribe, read, () => false)
}

/** The last measured height; empty while nobody follows it. */
let height: number | undefined
let followers = 0

function subscribeHeight(listener: () => void) {
  const update = () => {
    height = measureHeight()
    listener()
  }
  followers += 1
  window.addEventListener('resize', update)
  window.visualViewport?.addEventListener('resize', update)
  return () => {
    followers -= 1
    if (followers === 0) height = undefined
    window.removeEventListener('resize', update)
    window.visualViewport?.removeEventListener('resize', update)
  }
}
function measureHeight() {
  const visual = window.visualViewport
  // Pinch zoom must remain available; only use the keyboard-sized visual viewport at normal scale.
  return Math.round(
    visual && visual.scale === 1
      ? Math.min(window.innerHeight, visual.height)
      : window.innerHeight,
  )
}
/**
 * Reading the visual viewport makes the browser lay the page out first, and
 * React reads a snapshot again after every commit, when that is most work: for
 * the first screen, a layout of the whole shell. Measure on resize instead.
 */
function readHeight() {
  if (typeof window === 'undefined') return 0
  return (height ??= measureHeight())
}

/** Layout responds to available task space without rewriting persisted navigation preferences. */
export function useWorkbenchViewport() {
  const desktop = useMediaMatch('(min-width: 48rem)')
  const wide = useMediaMatch('(min-width: 64rem)')
  const height = useSyncExternalStore(subscribeHeight, readHeight, () => 0)
  return { desktop, wide, height }
}
