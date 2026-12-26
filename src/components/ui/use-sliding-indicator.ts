import * as React from 'react'

/**
 * Places an indicator over the checked option of a control that has no
 * indicator primitive, under the variables Base UI's Tabs.Indicator uses. It
 * stays hidden until there is something to measure, so the first placement
 * does not move.
 */
export function useSlidingIndicator<T extends HTMLElement>(checked: string) {
  const ref = React.useRef<T>(null)
  const place = React.useCallback(() => {
    const indicator = ref.current
    const item = indicator?.parentElement?.querySelector<HTMLElement>(checked)
    if (!indicator) return
    if (!item?.offsetWidth) {
      indicator.hidden = true
      return
    }
    const position = {
      left: item.offsetLeft,
      top: item.offsetTop,
      width: item.offsetWidth,
      height: item.offsetHeight,
    }
    for (const [side, value] of Object.entries(position))
      indicator.style.setProperty(`--active-tab-${side}`, `${value}px`)
    // Last, or it would be drawn at the origin first and slide in from there.
    indicator.hidden = false
  }, [checked])

  // Every render may have changed the choice, the options or their labels.
  React.useLayoutEffect(place)
  React.useEffect(() => {
    const list = ref.current?.parentElement
    if (!list || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(place)
    observer.observe(list)
    return () => observer.disconnect()
  }, [place])
  return ref
}
