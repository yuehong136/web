import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from 'react'

// A pointer resting on the trigger previews it; moving away closes it again.
const HOVER_OPEN_DELAY = 350
const HOVER_CLOSE_DELAY = 200

/**
 * Open state for a popover that a mouse previews on hover and a click or the
 * keyboard opens for good. Touch and pen only open it by tapping. A hover
 * preview never pulls focus into the popover (`openedByHover`).
 */
export function useHoverPopover() {
  const [open, setOpen] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const openedByHover = useRef(false)
  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  const onPointerEnter = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    clearTimer()
    if (open) return
    timer.current = setTimeout(() => {
      openedByHover.current = true
      setOpen(true)
    }, HOVER_OPEN_DELAY)
  }
  const onPointerLeave = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    clearTimer()
    if (!open || !openedByHover.current) return
    timer.current = setTimeout(() => setOpen(false), HOVER_CLOSE_DELAY)
  }
  const onOpenChange = (next: boolean) => {
    clearTimer()
    // Keep the opening mode through the close animation. A passive preview
    // must not move focus from the composer's input back to the marker.
    if (next) openedByHover.current = false
    setOpen(next)
  }
  const pinPreview = () => {
    clearTimer()
    openedByHover.current = false
  }
  return {
    open,
    onOpenChange,
    hoverProps: { onPointerEnter, onPointerLeave },
    pinPreview,
    /** The first click after hovering pins the card instead of dismissing it. */
    onTriggerClick: (event: MouseEvent<HTMLButtonElement>) => {
      if (!open || !openedByHover.current) return
      event.preventDefault()
      if (
        'preventBaseUIHandler' in event &&
        typeof event.preventBaseUIHandler === 'function'
      )
        event.preventBaseUIHandler()
      pinPreview()
      if (event.detail === 0) {
        const id = event.currentTarget.getAttribute('aria-controls')
        if (id) document.getElementById(id)?.focus({ preventScroll: true })
      }
    },
    /** A passive preview never takes or restores focus. */
    allowFocus: () => !openedByHover.current,
  }
}
