import { useCallback, useLayoutEffect, useRef, type UIEvent } from 'react'
import { useLocation } from 'react-router-dom'

const MAX_ENTRIES = 100
const positions = new Map<string, number>()

/**
 * Keeps the scroll position of a page's own scroll container for each history
 * entry, in memory: going back lands where the reader left, a new entry starts
 * at the top. `ready` says that the container shows this entry's content; until
 * then a scroll belongs to what was there before and is not recorded.
 */
export function useScrollMemory<T extends HTMLElement>(ready: boolean) {
  const { key } = useLocation()
  const ref = useRef<T>(null)
  const shown = useRef<string>(undefined)

  useLayoutEffect(() => {
    if (!ready || !ref.current) return
    ref.current.scrollTop = positions.get(key) ?? 0
    shown.current = key
  }, [key, ready])

  const onScroll = useCallback(
    (event: UIEvent<T>) => {
      if (shown.current !== key || event.target !== event.currentTarget) return
      positions.delete(key)
      positions.set(key, event.currentTarget.scrollTop)
      if (positions.size > MAX_ENTRIES)
        positions.delete(positions.keys().next().value!)
    },
    [key],
  )

  return { ref, onScroll }
}
