import {
  useLayoutEffect,
  useRef,
  type PropsWithChildren,
  type RefObject,
} from 'react'
import { spring } from 'motion'
import { animate } from 'motion/mini'
import { useReducedMotionPreference } from '@/themes'
import type { ComposerOrigin } from './composer-origin'

// ~320ms with a slight settle; the board's "composer docks" motion.
const DOCK_SPRING = { type: spring, visualDuration: 0.32, bounce: 0.12 }

/**
 * The docked composer starts where the welcome composer was and springs to the
 * bottom. Without an origin, or with reduced motion, it is simply there.
 *
 * The spring moves `transform` through the Web Animations API, so the browser
 * plays it off the main thread. It has to: the conversation view and the first
 * message render during the same 300 ms (some 130 ms of work on a fast
 * desktop), and a spring driven from script stops and jumps meanwhile.
 */
export function ComposerEntrance({
  origin,
  focusTarget,
  className,
  children,
}: PropsWithChildren<{
  origin: ComposerOrigin | null
  /** Receives focus when the welcome composer had it. */
  focusTarget?: RefObject<{ focus: () => void } | null>
  className?: string
}>) {
  const element = useRef<HTMLDivElement>(null)
  const consumed = useRef(false)
  const reduced = useReducedMotionPreference()
  useLayoutEffect(() => {
    if (!origin || consumed.current || !element.current) return
    consumed.current = true
    if (origin.focused) focusTarget?.current?.focus()
    if (reduced) return
    const offset = origin.top - element.current.getBoundingClientRect().top
    if (Math.abs(offset) < 1) return
    animate(
      element.current,
      // Ending on `none` leaves no containing block behind for the menus.
      { transform: [`translateY(${offset}px)`, 'none'] },
      DOCK_SPRING,
    )
  }, [focusTarget, origin, reduced])
  return (
    <div ref={element} data-composer-entrance className={className}>
      {children}
    </div>
  )
}
