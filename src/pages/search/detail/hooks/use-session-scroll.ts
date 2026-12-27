import { useLayoutEffect, useRef } from 'react'
import { rowInView, scrollTopOfRow } from '@/hooks/chat-scroll-position'
import type { SearchSession } from './search-session'

/** What says that the reader has taken over, anywhere on the page. */
const INPUTS = ['pointerdown', 'touchstart', 'wheel', 'keydown'] as const

/**
 * Opens the rounds where the reader left them. Tables, formulas and images
 * take their height some time after the rounds appear, so the place is held
 * until the reader does something.
 */
export function useSessionScroll(session: SearchSession) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const view = ref.current
    if (!view) return
    let returning = session.position
    const hold = () => {
      const top = returning && scrollTopOfRow(view, returning)
      if (typeof top === 'number') view.scrollTop = top
    }
    const letGo = () => {
      returning = undefined
    }
    hold()
    let observer: ResizeObserver | undefined
    if (returning && view.firstElementChild) {
      observer = new ResizeObserver(hold)
      observer.observe(view.firstElementChild)
    }
    const options = { capture: true, passive: true }
    for (const type of INPUTS) window.addEventListener(type, letGo, options)
    return () => {
      observer?.disconnect()
      for (const type of INPUTS)
        window.removeEventListener(type, letGo, options)
      session.position = returning ?? rowInView(view)
    }
  }, [session])
  return ref
}
