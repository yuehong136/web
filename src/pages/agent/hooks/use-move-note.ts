import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react'

/** From the pointer to the icon beside it, in pixels. */
const BESIDE = 12

/**
 * The note icon that follows the pointer from the click on the note button to
 * the click that places the note; Escape gives up. The pointer is tracked only
 * in between, and moves the icon without rendering: a render here is a render
 * of the canvas.
 */
export function useMoveNote() {
  const ref = useRef<HTMLDivElement>(null)
  const start = useRef({ clientX: 0, clientY: 0 })
  const [imgVisible, setImgVisible] = useState(false)

  const showImage = useCallback(
    ({ clientX, clientY }: ReactMouseEvent<HTMLElement>) => {
      start.current = { clientX, clientY }
      setImgVisible(true)
    },
    [],
  )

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
      const icon = ref.current
      if (!icon) return
      const origin = icon.offsetParent?.getBoundingClientRect()
      icon.style.top = `${clientY - (origin?.top ?? 0) + BESIDE}px`
      icon.style.left = `${clientX - (origin?.left ?? 0) + BESIDE}px`
    }
    const giveUp = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hideImage()
    }

    follow(start.current)
    window.addEventListener('mousemove', follow)
    window.addEventListener('keydown', giveUp)
    return () => {
      window.removeEventListener('mousemove', follow)
      window.removeEventListener('keydown', giveUp)
    }
  }, [imgVisible, hideImage])

  return { ref, showImage, hideImage, imgVisible }
}
