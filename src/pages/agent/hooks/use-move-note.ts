import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react'

/**
 * The note icon that follows the pointer from the click on the note button to
 * the click that places the note. The pointer is tracked only in between, and
 * moves the icon without rendering: a render here is a render of the canvas.
 */
export function useMoveNote() {
  const ref = useRef<SVGSVGElement>(null)
  const start = useRef({ clientX: 0, clientY: 0 })
  const [imgVisible, setImgVisible] = useState(false)

  const showImage = useCallback((event: ReactMouseEvent<HTMLElement>) => {
    // Pressing the button with the keyboard reports no pointer position.
    const button = event.currentTarget.getBoundingClientRect()
    start.current = event.detail
      ? { clientX: event.clientX, clientY: event.clientY }
      : { clientX: button.left, clientY: button.top }
    setImgVisible(true)
  }, [])

  const hideImage = useCallback(() => setImgVisible(false), [])

  useLayoutEffect(() => {
    if (!imgVisible) return
    const follow = ({
      clientX,
      clientY,
    }: {
      clientX: number
      clientY: number
    }) => {
      if (!ref.current) return
      ref.current.style.top = `${clientY - 70}px`
      ref.current.style.left = `${clientX + 10}px`
    }

    follow(start.current)
    window.addEventListener('mousemove', follow)
    return () => window.removeEventListener('mousemove', follow)
  }, [imgVisible])

  return { ref, showImage, hideImage, imgVisible }
}
