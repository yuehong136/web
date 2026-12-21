import {
  atFrame,
  brushCapacity,
  reviewPoint,
  type ScreenStore,
} from './screening-model'

export type PixelRect = { x: number; y: number; width: number; height: number }
export type PixelScan = { count: number; bounds: PixelRect | null }

// Compare native-size browser-decoded sRGB samples, never the scaled display
// or its annotations. Reuse A's disposable readback buffer as the alpha mask.
export function markDifferences(
  before: Uint32Array,
  after: Uint32Array,
  width: number,
  height: number,
): PixelScan {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    before.length !== width * height ||
    before.length !== after.length ||
    before.buffer === after.buffer
  )
    throw new RangeError('Invalid board samples')
  let left = width,
    top = height,
    right = -1,
    bottom = -1,
    count = 0
  for (let i = 0; i < before.length; i++) {
    if (before[i] === after[i]) {
      before[i] = 0
      continue
    }
    before[i] = 0xffffffff
    count++
    const x = i % width,
      y = Math.floor(i / width)
    if (x < left) left = x
    if (x > right) right = x
    if (y < top) top = y
    bottom = y
  }
  return {
    count,
    bounds: count
      ? { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
      : null,
  }
}

// Leave enough of the unchanged design visible to locate a one-pixel edit.
// When a change touches an edge, move the crop inward rather than truncating it.
export function frameChanges(
  rect: PixelRect,
  width: number,
  height: number,
): PixelRect {
  const pad = Math.ceil(Math.max(rect.width, rect.height) * 0.15)
  const w = Math.min(
    width,
    Math.max(rect.width + pad * 2, Math.ceil(width / 6)),
  )
  const h = Math.min(
    height,
    Math.max(rect.height + pad * 2, Math.ceil(height / 6)),
  )
  return {
    x: Math.min(
      width - w,
      Math.max(0, rect.x - Math.floor((w - rect.width) / 2)),
    ),
    y: Math.min(
      height - h,
      Math.max(0, rect.y - Math.floor((h - rect.height) / 2)),
    ),
    width: w,
    height: h,
  }
}

// A difference is measured in original pixels even while zoomed. Use the
// existing drawing contract and leave a small gap so the pen misses the edit.
export function draftDifference(
  store: ScreenStore,
  box: PixelRect,
  width: number,
  height: number,
) {
  const s = store.getState()
  if (s.posting || s.reply || s.frames !== 1 || brushCapacity(s.marks) < 4)
    return false
  const pad = Math.ceil(Math.min(width, height) / 100)
  const area = { left: 0, top: 0, width, height }
  const points = [
    ...reviewPoint(box.x - pad, box.y - pad, area),
    ...reviewPoint(box.x + box.width + pad, box.y + box.height + pad, area),
  ]
  if (
    !s.marks.some(
      (item) =>
        item.tool === 'box' && item.points.every((n, i) => points[i] === n),
    )
  ) {
    store.setState({
      tool: 'move',
      range: atFrame(0),
      marks: [...s.marks, { tool: 'box', color: s.color, points }],
    })
  }
  return true
}
