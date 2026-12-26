/** Pan and zoom arithmetic for pictures. No DOM: `usePanZoom` applies it. */

export interface Size {
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

/**
 * Where a picture sits: its centre relative to the centre of the viewport, in
 * CSS pixels, and how many CSS pixels one picture pixel takes. Pointers use
 * the same origin.
 */
export interface View extends Point {
  scale: number
}

export interface Frame {
  content: Size
  viewport: Size
}

/** 800 %, or four times "fit" for a picture so small that it fits enlarged. */
const MAX_SCALE = 8

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

/** Nothing is gained by zooming out further than the whole picture. */
export function scaleRange({ content, viewport }: Frame) {
  const min = Math.min(
    viewport.width / content.width,
    viewport.height / content.height,
  )
  return { min, max: Math.max(MAX_SCALE, min * 4) }
}

export function fitView(frame: Frame): View {
  return { x: 0, y: 0, scale: scaleRange(frame).min }
}

/** The tolerance absorbs rounding, not a deliberate zoom step. */
export function isFitted(view: View, frame: Frame) {
  return view.scale <= scaleRange(frame).min * 1.001
}

/** Keeps the scale in range and the edges of the picture out of the viewport. */
export function settle(view: View, frame: Frame): View {
  const { min, max } = scaleRange(frame)
  const scale = clamp(view.scale, min, max)
  const room = (content: number, viewport: number) =>
    Math.max(0, (content * scale - viewport) / 2)
  const x = room(frame.content.width, frame.viewport.width)
  const y = room(frame.content.height, frame.viewport.height)
  return { x: clamp(view.x, -x, x), y: clamp(view.y, -y, y), scale }
}

/**
 * Changes the scale and brings what was at `from` to `to`, wherever that puts
 * the edges: `settle` has to follow. Continuing a zoom from the unsettled view
 * reaches the point under the pointer even if the first steps, too small to
 * overflow the viewport, had to stay centred.
 */
export function zoomToward(
  view: View,
  target: number,
  from: Point,
  to: Point,
  frame: Frame,
): View {
  const { min, max } = scaleRange(frame)
  const scale = clamp(target, min, max)
  const ratio = scale / view.scale
  return {
    x: to.x - (from.x - view.x) * ratio,
    y: to.y - (from.y - view.y) * ratio,
    scale,
  }
}

/** Changes the scale while the picture under `anchor` stays where it is. */
export function zoomTo(
  view: View,
  scale: number,
  anchor: Point,
  frame: Frame,
): View {
  return settle(zoomToward(view, scale, anchor, anchor, frame), frame)
}

export function panBy(view: View, dx: number, dy: number, frame: Frame): View {
  return settle({ ...view, x: view.x + dx, y: view.y + dy }, frame)
}

const middle = ([a, b = a]: Point[]) => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
})
const spread = ([a, b = a]: Point[]) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * A drag (one pointer) or a pinch (two): `from` and `to` are the same pointers
 * when the gesture began and now. Working from the start of the gesture keeps
 * the picture under the fingers after they come back from beyond a limit.
 */
export function dragView(
  start: View,
  from: Point[],
  to: Point[],
  frame: Frame,
): View {
  const ratio = from.length > 1 ? spread(to) / Math.max(1, spread(from)) : 1
  return settle(
    zoomToward(start, start.scale * ratio, middle(from), middle(to), frame),
    frame,
  )
}

/**
 * Double-click switches between the whole picture and its actual pixels. When
 * those are about the same size, or the picture is shown enlarged, it looks
 * twice as close instead.
 */
export function toggleScale(view: View, frame: Frame) {
  const { min } = scaleRange(frame)
  if (!isFitted(view, frame)) return min
  return min < 0.95 ? 1 : min * 2
}

/** Zoom factor of one wheel event. Browsers report a trackpad pinch as Ctrl+wheel. */
export function wheelFactor(
  event: Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'ctrlKey'>,
) {
  const distance = event.deltaY * (event.deltaMode ? 16 : 1)
  const rate = event.ctrlKey ? 0.012 : 0.002
  return Math.exp(-clamp(distance * rate, -0.4, 0.4))
}

/** A notch of a mouse wheel, as opposed to the fine steps of a trackpad. */
export function isWheelNotch(event: Pick<WheelEvent, 'deltaY' | 'deltaMode'>) {
  return event.deltaMode !== 0 || Math.abs(event.deltaY) >= 40
}

/** Moves the least that brings a point of the picture into sight. */
export function reveal(
  view: View,
  point: Point,
  frame: Frame,
  margin = 0,
): View {
  const { content, viewport } = frame
  const shift = (offset: number, length: number) => {
    const edge = Math.max(0, length / 2 - margin)
    return clamp(offset, -edge, edge) - offset
  }
  return panBy(
    view,
    shift(view.x + (point.x - content.width / 2) * view.scale, viewport.width),
    shift(
      view.y + (point.y - content.height / 2) * view.scale,
      viewport.height,
    ),
    frame,
  )
}
