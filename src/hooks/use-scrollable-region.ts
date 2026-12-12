import { useEffect, useRef, useState } from 'react'

/** Nested text regions get a keyboard stop only when there is more to read.
 * Also remeasure when a collapsed section opens or the viewport changes. */
export function useScrollableRegion<T extends HTMLElement>(
  label: string,
  content: unknown,
) {
  const ref = useRef<T>(null)
  const [scrollable, setScrollable] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () =>
      setScrollable(
        element.scrollHeight > element.clientHeight ||
          element.scrollWidth > element.clientWidth,
      )
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [content])

  return {
    ref,
    role: scrollable ? ('region' as const) : undefined,
    'aria-label': scrollable ? label : undefined,
    tabIndex: scrollable ? 0 : undefined,
  }
}
