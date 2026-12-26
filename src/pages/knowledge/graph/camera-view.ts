/** The part of the canvas that nothing covers, in pixels from its corner. */
export interface Area {
  left: number
  top: number
  width: number
  height: number
}

/** `x` and `y` are the point of the graph in the middle of the area. */
export interface View {
  zoom: number
  x: number
  y: number
}

export interface Box {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

interface Disc {
  x: number
  y: number
  r: number
}

export function boxOf(discs: Iterable<Disc>): Box | null {
  let box: Box | null = null
  for (const { x, y, r } of discs) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    box ??= { minX: x, minY: y, maxX: x, maxY: y }
    box.minX = Math.min(box.minX, x - r)
    box.minY = Math.min(box.minY, y - r)
    box.maxX = Math.max(box.maxX, x + r)
    box.maxY = Math.max(box.maxY, y + r)
  }
  return box
}

/** Everything in the box as large as it goes, but not beyond `maxZoom`. */
export function fitTo(box: Box, area: Area, maxZoom: number): View {
  const width = Math.max(box.maxX - box.minX, 1)
  const height = Math.max(box.maxY - box.minY, 1)
  return {
    zoom: Math.min(area.width / width, area.height / height, maxZoom),
    x: (box.minX + box.maxX) / 2,
    y: (box.minY + box.maxY) / 2,
  }
}

/** How far `low`–`high` has to move to lie between `min` and `max`. */
const shift = (low: number, high: number, min: number, max: number) =>
  Math.max(0, min - low) || Math.min(0, max - high)

/** The nearest view of the same scale that has the box in the area. */
export function bringInto(box: Box, area: Area, view: View): View {
  const halfWidth = area.width / view.zoom / 2
  const halfHeight = area.height / view.zoom / 2
  return {
    zoom: view.zoom,
    x:
      view.x -
      shift(box.minX, box.maxX, view.x - halfWidth, view.x + halfWidth),
    y:
      view.y -
      shift(box.minY, box.maxY, view.y - halfHeight, view.y + halfHeight),
  }
}

/** In between two views. Everything on screen travels in a straight line,
 * so the move reads as one flight and not as a zoom and a pan. */
export function between(from: View, to: View, progress: number): View {
  if (progress >= 1) return to
  const ratio = to.zoom / from.zoom
  const zoom = from.zoom * ratio ** progress
  const left =
    Math.abs(ratio - 1) < 0.001
      ? 1 - progress
      : (1 / zoom - 1 / to.zoom) / (1 / from.zoom - 1 / to.zoom)
  return {
    zoom,
    x: to.x + (from.x - to.x) * left,
    y: to.y + (from.y - to.y) * left,
  }
}
