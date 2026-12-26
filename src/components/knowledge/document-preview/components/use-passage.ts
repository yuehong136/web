import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type RefObject,
} from 'react'
import type { SourceLocation } from '@/lib/knowledge/source-location'
import type { OnLocate } from '../types'
import { markPlaces, type Place } from './passage-places'

/** Everywhere the passage `key` stands in the document. */
export interface PassageMatches<Match> {
  key: string
  items: Match[]
}

/**
 * Moves a reader to a passage once it is found, and then only when another
 * passage is asked for: a re-render or a refetch never moves the reader.
 */
export function usePassage<Match>({
  location,
  onLocate,
  matches,
  visible,
  reveal,
}: {
  location?: SourceLocation
  onLocate?: OnLocate
  /** Null until the document was looked through. */
  matches: PassageMatches<Match> | null
  /** Nothing can be placed while the document is hidden or not laid out. */
  visible: boolean
  reveal: (match: Match, animate: boolean) => void
}) {
  const key = location?.key ?? ''
  const [position, setPosition] = useState({ key, index: 0, visit: 1 })
  if (position.key !== key)
    setPosition({ key, index: 0, visit: position.visit + 1 })
  const shown = useRef<string | null>(null)
  /** The first passage opens in place; the reader is moved to later ones. */
  const opened = useRef(false)
  const current = matches && matches.key === key ? matches : null
  const index = current && position.index in current.items ? position.index : 0

  const report = useEffectEvent((found: PassageMatches<Match>) =>
    onLocate?.({ key: found.key, count: found.items.length }),
  )
  useEffect(() => {
    if (current) report(current)
  }, [current])

  const show = useEffectEvent((found: PassageMatches<Match>) => {
    if (shown.current === found.key) return
    shown.current = found.key
    if (0 in found.items) reveal(found.items[0], opened.current)
  })
  const hasLocation = Boolean(location)
  useEffect(() => {
    if (!hasLocation) shown.current = null
    if (!visible || (hasLocation && !current)) return
    if (current) show(current)
    opened.current = true
  }, [hasLocation, current, visible])

  return {
    index,
    /** Grows with every arrival at a match. */
    visit: position.visit,
    /** Null while the passage is being looked for. */
    count: current ? current.items.length : null,
    go: (next: number) => {
      if (!current || !(next in current.items)) return
      setPosition({ key, index: next, visit: position.visit + 1 })
      reveal(current.items[next], true)
    },
  }
}

/** False while the element's tab is hidden. */
function useVisible(
  element: RefObject<HTMLElement | null>,
  watch: boolean,
): boolean {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const target = element.current
    if (!watch || !target) return
    const measure = () => setVisible(target.getBoundingClientRect().width > 0)
    const observer = new ResizeObserver(measure)
    observer.observe(target)
    // An element that is hidden from the start is not reported.
    measure()
    return () => observer.disconnect()
  }, [element, watch])
  return visible
}

/** Finds a passage in a rendered document, marks it there and moves to it. */
export function useRenderedPassage({
  location,
  onLocate,
  frame,
  rendered,
  find,
  reveal,
}: {
  location?: SourceLocation
  onLocate?: OnLocate
  /** The element that shows the document. */
  frame: RefObject<HTMLElement | null>
  /** Identifies the rendered document; null until it is there. */
  rendered: unknown
  find: (location: SourceLocation) => Place[][]
  reveal: (places: Place[], animate: boolean) => void
}) {
  const [found, setFound] = useState<
    (PassageMatches<Place[]> & { rendered: unknown }) | null
  >(null)
  const search = useEffectEvent((next: SourceLocation) =>
    setFound({ key: next.key, items: find(next), rendered }),
  )
  useEffect(() => {
    if (!location || !rendered) return
    const frame = requestAnimationFrame(() => search(location))
    return () => cancelAnimationFrame(frame)
  }, [location, rendered])

  const matches = found?.rendered === rendered ? found : null
  // A format may put its frame up only together with the document.
  const visible = useVisible(frame, Boolean(location && rendered))
  const passage = usePassage({
    location,
    onLocate,
    matches,
    visible,
    reveal,
  })
  const marked = matches && matches.key === location?.key ? matches.items : null
  const { index } = passage
  useEffect(
    () => (marked ? markPlaces(marked, index) : undefined),
    [marked, index],
  )
  return passage
}
