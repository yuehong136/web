import { useLayoutEffect, useRef } from 'react'

/** Keep the summary in view when a proposal opens. Follow subsequent selections from the filmstrip or playback. */
export function useDirectorSelection(
  selected: boolean,
  request: number,
  expanded: boolean,
) {
  const el = useRef<HTMLElement>(null)
  const previous = useRef({ selected, request, expanded })
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = { selected, request, expanded }
    const item = el.current
    if (!selected || expanded || !item) return
    // A repeated click may target the only change after the user has scrolled back up.
    if (before.selected && !before.expanded && before.request === request)
      return
    const host = item.closest('.da-scroll')
    if (!host) return
    const bounds = host.getBoundingClientRect()
    const box = item.getBoundingClientRect()
    // A tall decision should start at its heading. Leave the monitor and the outer page in place.
    const top = box.top - bounds.top
    const bottom = box.bottom - bounds.bottom
    if (top < 0 || (bottom > 0 && box.height > bounds.height))
      host.scrollTop += top
    else if (bottom > 0) host.scrollTop += bottom
  }, [selected, request, expanded])
  return el
}
