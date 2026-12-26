import { prefersReducedMotion } from '@/themes/appearance'

/** Something in a document a passage covers: a stretch of text or a row. */
export type Place = Range | Element

const NAMES = {
  other: 'source-passage',
  current: 'source-passage-current',
} as const

/**
 * Marks the places of a passage and returns how to undo it. Text is marked
 * with the CSS Custom Highlight API, which leaves the document's nodes as they
 * are; a browser without it shows the place without a mark.
 */
export function markPlaces(
  matches: readonly Place[][],
  current: number,
): () => void {
  const undo = matches.map((places, index) => {
    const name = index === current ? 'current' : 'other'
    return places.map((place) => {
      if (place instanceof Element) {
        place.setAttribute('data-source-passage', name)
        return () => place.removeAttribute('data-source-passage')
      }
      return markRange(place, NAMES[name])
    })
  })
  return () => undo.flat().forEach((run) => run())
}

function markRange(range: Range, name: string): () => void {
  // A sandboxed frame has its own window, and with it its own registry.
  const view = range.startContainer.ownerDocument?.defaultView
  const registry = view?.CSS?.highlights
  if (!view || !registry || !view.Highlight) return () => {}
  let highlight = registry.get(name)
  if (!highlight) {
    highlight = new view.Highlight()
    registry.set(name, highlight)
  }
  highlight.add(range)
  return () => {
    registry.get(name)?.delete(range)
  }
}

export interface Area {
  top: number
  bottom: number
  left: number
  right: number
}

export function areaOf(places: readonly Place[]): Area | null {
  const areas = places
    .map((place) => place.getBoundingClientRect())
    .filter((area) => area.width > 0 || area.height > 0)
  if (!areas.length) return null
  return {
    top: Math.min(...areas.map((area) => area.top)),
    bottom: Math.max(...areas.map((area) => area.bottom)),
    left: Math.min(...areas.map((area) => area.left)),
    right: Math.max(...areas.map((area) => area.right)),
  }
}

/** Where to scroll so that the area stands in the upper half of the view. */
export function scrollTarget(scroller: Element, area: Area) {
  const isRoot = scroller === scroller.ownerDocument.scrollingElement
  const frame = isRoot ? { top: 0, left: 0 } : scroller.getBoundingClientRect()
  const { clientHeight, clientWidth, scrollTop, scrollLeft } = scroller
  const room = clientHeight - (area.bottom - area.top)
  const top = area.top - frame.top
  const left = area.left - frame.left
  const right = area.right - frame.left
  return {
    top: Math.max(0, scrollTop + top - Math.max(24, room / 3)),
    left:
      left >= 0 && right <= clientWidth
        ? scrollLeft
        : Math.max(
            0,
            scrollLeft + left - Math.max(16, (clientWidth - right + left) / 2),
          ),
  }
}

/**
 * A place far away is approached first, so that the movement still tells the
 * direction without running through the whole document.
 */
export function scrollToPlace(
  scroller: Element,
  { top, left }: { top: number; left: number },
  animate: boolean,
) {
  if (!animate || prefersReducedMotion()) {
    scroller.scrollTo({ top, left, behavior: 'instant' })
    return
  }
  const distance = top - scroller.scrollTop
  const step = scroller.clientHeight
  if (Math.abs(distance) > 2 * step)
    scroller.scrollTo({
      top: top - Math.sign(distance) * step,
      left,
      behavior: 'instant',
    })
  scroller.scrollTo({ top, left, behavior: 'smooth' })
}
