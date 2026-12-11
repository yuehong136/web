import { useEffect, useRef, useState } from 'react'

export interface SpinDelayOptions {
  /** How long work may run before anything is shown, in ms. */
  delay?: number
  /** Once shown, the least time it stays, in ms, so it never flickers. */
  minDuration?: number
}

/**
 * Whether to show a pending indicator for `loading`: not at all for work that
 * ends within `delay`, and for at least `minDuration` once it appears. The
 * two thresholds are those of the `spin-delay` package; state only changes
 * from timers, never during an effect.
 */
export function useSpinDelay(
  loading: boolean,
  { delay = 500, minDuration = 200 }: SpinDelayOptions = {},
): boolean {
  const [visible, setVisible] = useState(false)
  const shownAt = useRef(0)

  useEffect(() => {
    if (loading === visible) return
    const wait = loading
      ? delay
      : Math.max(0, shownAt.current + minDuration - Date.now())
    const timer = setTimeout(() => {
      if (loading) shownAt.current = Date.now()
      setVisible(loading)
    }, wait)
    return () => clearTimeout(timer)
  }, [loading, visible, delay, minDuration])

  return visible
}
