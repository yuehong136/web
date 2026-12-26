import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import {
  dragView,
  fitView,
  isFitted,
  isWheelNotch,
  panBy,
  reveal,
  scaleRange,
  settle,
  toggleScale,
  wheelFactor,
  zoomTo,
  zoomToward,
  type Frame,
  type Point,
  type Size,
  type View,
} from '@/lib/pan-zoom'

const CENTER: Point = { x: 0, y: 0 }
const ZOOM_STEP = 1.5
/** Zoom by a factor, or move the picture by a sixth of the viewport. */
const KEYS: Record<string, number | Point | undefined> = {
  '+': ZOOM_STEP,
  '=': ZOOM_STEP,
  '-': 1 / ZOOM_STEP,
  _: 1 / ZOOM_STEP,
  ArrowLeft: { x: 1, y: 0 },
  ArrowRight: { x: -1, y: 0 },
  ArrowUp: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: -1 },
}

interface PanZoomOptions {
  /** Picture size in pixels. Gestures start once it is known. */
  size?: Size
  /** Space kept free around a fitted picture, in CSS pixels. */
  padding?: number
  /**
   * The picture is a new subject when this changes, and is fitted again.
   * Another picture of the same size keeps the current zoom and position, so
   * two candidates can be compared in detail, even if its size is unknown for
   * a moment while it loads.
   */
  subject?: string
  /**
   * A plain drag pans and a double-click zooms. Leave it off while the content
   * uses the pointer itself; holding Space, the middle button and two fingers
   * still pan.
   */
  drag?: boolean
  /** A second finger turned the content's own touch into a pinch: undo it. */
  onTakeover?: () => void
}

const isTyping = (target: EventTarget | null) =>
  target instanceof Element &&
  !!target.closest('input, textarea, select, [contenteditable]')

/**
 * Zooms a picture around the pointer and pans it within its bounds. Put
 * `viewport` on an element with the class `pan-zoom` and `content` on its
 * `pan-zoom-content` child (styles/pan-zoom.css). Inside the viewport the keys
 * + - 0 zoom, and with `drag` the arrows pan.
 *
 * The position is written to the element directly: a gesture renders React
 * only when the displayed scale changes. The size is laid out, not scaled by a
 * transform, so hairlines and markers inside keep their thickness, and
 * `getBoundingClientRect()` gives the content its pointer coordinates.
 */
export function usePanZoom({
  size,
  padding = 0,
  subject,
  drag = false,
  onTakeover,
}: PanZoomOptions) {
  // State, not a ref: inside a dialog it appears later than the owner mounts.
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null)
  const surface = useRef<HTMLDivElement | null>(null)
  const frame = useRef<Frame | null>(null)
  const view = useRef<View | null>(null)
  /** The last picture and where it was. */
  const last = useRef<{ view: View; frame: Frame; subject?: string } | null>(
    null,
  )
  const [display, setDisplay] = useState({
    scale: 0,
    fitted: true,
    maxed: false,
  })
  const latest = useRef({ drag, onTakeover })
  useLayoutEffect(() => {
    latest.current = { drag, onTakeover }
  })
  useLayoutEffect(() => {
    viewport?.toggleAttribute('data-drag', drag)
  }, [viewport, drag])

  const show = useCallback((next: View, motion?: 'notch' | 'step') => {
    const node = surface.current
    const bounds = frame.current
    if (!bounds) return
    view.current = next
    const { content, viewport: visible } = bounds
    const width = content.width * next.scale
    const height = content.height * next.scale
    if (node) {
      if (motion) node.dataset.motion = motion
      else delete node.dataset.motion
      node.style.width = `${width}px`
      node.style.height = `${height}px`
      node.style.transform = `translate(calc(-50% + ${next.x}px), calc(-50% + ${next.y}px))`
    }
    node?.parentElement?.toggleAttribute(
      'data-overflow',
      width > visible.width + 1 || height > visible.height + 1,
    )
    const scale = Math.round(next.scale * 1000) / 1000
    const fitted = isFitted(next, bounds)
    const maxed = next.scale >= scaleRange(bounds).max
    setDisplay((old) =>
      old.scale === scale && old.fitted === fitted && old.maxed === maxed
        ? old
        : { scale, fitted, maxed },
    )
  }, [])

  const content = useCallback(
    (node: HTMLDivElement | null) => {
      surface.current = node
      if (node && view.current) show(view.current)
    },
    [show],
  )

  const width = size?.width
  const height = size?.height
  useLayoutEffect(() => {
    const node = viewport
    if (!node || !width || !height) return
    const old = last.current
    if (
      old?.subject === subject &&
      old?.frame.content.width === width &&
      old.frame.content.height === height
    ) {
      view.current = old.view
      frame.current = old.frame
    }
    const measure = () => {
      const visible = {
        width: node.clientWidth - 2 * padding,
        height: node.clientHeight - 2 * padding,
      }
      if (visible.width <= 0 || visible.height <= 0) return
      const kept =
        view.current && frame.current && !isFitted(view.current, frame.current)
          ? view.current
          : undefined
      frame.current = { content: { width, height }, viewport: visible }
      show(kept ? settle(kept, frame.current) : fitView(frame.current))
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(node)
    return () => {
      resize.disconnect()
      last.current = view.current &&
        frame.current && {
          view: view.current,
          frame: frame.current,
          subject,
        }
      // Without a picture the pointer and Space belong to what replaces it,
      // such as a button to load it again.
      view.current = null
      frame.current = null
    }
  }, [viewport, width, height, padding, subject, show])

  useEffect(() => {
    const node = viewport
    if (!node) return
    // Pointers that pan, and a lone finger that so far belongs to the content.
    const points = new Map<number, Point>()
    let gesture: { view: View; from: Point[] } | undefined
    // Where a wheel zoom at one spot is heading; void once anything else moved
    // the picture, which `shown` tells.
    let aim: { point: Point; view: View; shown: View } | undefined
    let holding = false
    let moved = false
    let replaying = false

    const at = (event: MouseEvent): Point => {
      const box = node.getBoundingClientRect()
      return {
        x: event.clientX - box.left - box.width / 2,
        y: event.clientY - box.top - box.height / 2,
      }
    }
    const begin = () => {
      if (view.current)
        gesture = { view: view.current, from: [...points.values()] }
    }

    const down = (event: PointerEvent) => {
      if (!view.current) return
      const touch = event.pointerType === 'touch'
      const second = touch && points.size > 0
      const ours =
        !!gesture ||
        second ||
        holding ||
        event.button === 1 ||
        (latest.current.drag && event.button === 0)
      if (touch || ours) points.set(event.pointerId, at(event))
      if (!ours) return
      event.preventDefault()
      event.stopPropagation()
      if (second && !gesture) latest.current.onTakeover?.()
      for (const id of points.keys()) node.setPointerCapture(id)
      node.dataset.panning = ''
      begin()
    }
    const move = (event: PointerEvent) => {
      if (!points.has(event.pointerId)) return
      points.set(event.pointerId, at(event))
      if (!gesture || !frame.current) return
      event.stopPropagation()
      moved = true
      show(
        dragView(
          gesture.view,
          gesture.from,
          [...points.values()],
          frame.current,
        ),
      )
    }
    const up = (event: PointerEvent) => {
      if (!points.delete(event.pointerId) || !gesture) return
      event.stopPropagation()
      // One finger of a pinch was lifted: the other goes on from here.
      if (points.size) return begin()
      gesture = undefined
      delete node.dataset.panning
    }

    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      if (!event.deltaY || gesture || !view.current || !frame.current) return
      const point = at(event)
      const same =
        aim?.shown === view.current &&
        Math.hypot(point.x - aim.point.x, point.y - aim.point.y) < 2
      const start = same && aim ? aim.view : view.current
      const next = zoomToward(
        start,
        start.scale * wheelFactor(event),
        point,
        point,
        frame.current,
      )
      show(
        settle(next, frame.current),
        isWheelNotch(event) ? 'notch' : undefined,
      )
      aim = {
        point: same && aim ? aim.point : point,
        view: next,
        shown: view.current,
      }
    }
    const double = (event: MouseEvent) => {
      if (!latest.current.drag || !view.current || !frame.current) return
      const scale = toggleScale(view.current, frame.current)
      show(zoomTo(view.current, scale, at(event), frame.current), 'step')
    }

    // Space pans while it is held, wherever the focus is, as long as the
    // pointer is over the picture. The content may use Space itself, so it only
    // gets the key on release, and only if nothing was moved meanwhile.
    const hold = (event: KeyboardEvent) => {
      if (event.key !== ' ' || replaying || !view.current) return
      if (isTyping(event.target)) return
      if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey)
        return
      const inside = event.target instanceof Node && node.contains(event.target)
      if (!inside && !node.matches(':hover')) return
      if (inside) {
        event.preventDefault()
        event.stopPropagation()
      }
      if (holding) return
      holding = true
      moved = false
      node.dataset.hold = ''
    }
    const letGo = () => {
      holding = false
      delete node.dataset.hold
    }
    const release = (event: KeyboardEvent) => {
      if (event.key !== ' ' || !holding) return
      letGo()
      const { target } = event
      if (moved) {
        // The tool button that still has the focus was not meant.
        event.preventDefault()
      } else if (target instanceof Node && node.contains(target)) {
        replaying = true
        target.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: ' ',
            code: 'Space',
            shiftKey: event.shiftKey,
            bubbles: true,
            cancelable: true,
          }),
        )
        replaying = false
      }
    }

    const capture = { capture: true }
    node.addEventListener('pointerdown', down, capture)
    node.addEventListener('pointermove', move, capture)
    node.addEventListener('pointerup', up, capture)
    node.addEventListener('pointercancel', up, capture)
    node.addEventListener('wheel', wheel, { passive: false })
    node.addEventListener('dblclick', double)
    window.addEventListener('keydown', hold, capture)
    window.addEventListener('keyup', release, capture)
    window.addEventListener('blur', letGo)
    return () => {
      node.removeEventListener('pointerdown', down, capture)
      node.removeEventListener('pointermove', move, capture)
      node.removeEventListener('pointerup', up, capture)
      node.removeEventListener('pointercancel', up, capture)
      node.removeEventListener('wheel', wheel)
      node.removeEventListener('dblclick', double)
      window.removeEventListener('keydown', hold, capture)
      window.removeEventListener('keyup', release, capture)
      window.removeEventListener('blur', letGo)
    }
  }, [viewport, show])

  const step = useCallback(
    (change: (view: View, frame: Frame) => View) => {
      if (view.current && frame.current)
        show(change(view.current, frame.current), 'step')
    },
    [show],
  )
  const zoomBy = useCallback(
    (factor: number) =>
      step((view, frame) => zoomTo(view, view.scale * factor, CENTER, frame)),
    [step],
  )
  const fit = useCallback(() => step((_, frame) => fitView(frame)), [step])

  const press = useCallback(
    (event: KeyboardEvent, scope: EventTarget | null) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        isTyping(event.target) ||
        // Keys of a menu or popover opened from here arrive through React.
        !(scope instanceof Node && event.target instanceof Node) ||
        !scope.contains(event.target)
      )
        return
      const change = KEYS[event.key]
      if (typeof change === 'number') zoomBy(change)
      else if (event.key === '0') fit()
      else if (
        change &&
        latest.current.drag &&
        surface.current?.parentElement?.hasAttribute('data-overflow')
      )
        step((view, frame) =>
          panBy(
            view,
            (change.x * frame.viewport.width) / 6,
            (change.y * frame.viewport.height) / 6,
            frame,
          ),
        )
      else return
      event.preventDefault()
    },
    [zoomBy, fit, step],
  )
  useEffect(() => {
    const listener = (event: KeyboardEvent) => press(event, viewport)
    viewport?.addEventListener('keydown', listener)
    return () => viewport?.removeEventListener('keydown', listener)
  }, [viewport, press])

  /** Brings a point of the picture, in its own pixels, into the viewport. */
  const revealPoint = useCallback(
    (point: Point, margin?: number) => {
      if (view.current && frame.current)
        show(reveal(view.current, point, frame.current, margin), 'step')
    },
    [show],
  )

  return {
    viewport: setViewport,
    content,
    ...display,
    zoomIn: () => zoomBy(ZOOM_STEP),
    zoomOut: () => zoomBy(1 / ZOOM_STEP),
    fit,
    reveal: revealPoint,
    /** The same keys for a larger area, such as the dialog around the picture. */
    onKeyDown: (event: ReactKeyboardEvent) =>
      press(event.nativeEvent, event.currentTarget),
  }
}
