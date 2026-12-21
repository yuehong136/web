import { aimAt, type Aim, type Window } from './take-window'

type ShotRange = Pick<Window, 'start' | 'end'>

export function positionAt(at: number, { start, end }: ShotRange) {
  return start + Math.round((at * (end - start - 1)) / 10000)
}
function normalized(frame: number, { start, end }: ShotRange) {
  return Math.round(((frame - start) * 10000) / (end - start - 1))
}

// Retain imported timing. Only quantize the point the artist actually moves,
// with at least one visible frame between consecutive keys.
export function frameSlot(points: Aim[], i: number, range: ShotRange) {
  const { start, end } = range
  if (end - start < 2 || !points[i]) return undefined
  const frame = (k: Aim) => positionAt(k.at, range)
  const at = frame(points[i])
  const min = i ? frame(points[i - 1]) + 1 : start
  const max = i + 1 < points.length ? frame(points[i + 1]) - 1 : end - 1
  const locked = !i || i === points.length - 1 || min > max
  return {
    at,
    min,
    max,
    locked,
    position: (n: number) =>
      locked || !Number.isFinite(n)
        ? points[i].at
        : normalized(Math.min(max, Math.max(min, Math.round(n))), range),
  }
}

// Prefer the playhead. From an existing key split the largest free interval.
export function insertPoint(points: Aim[], range: Window) {
  if (points.length >= 8 || range.end - range.start <= points.length) return
  const visible = points.map((p) => ({ ...p, at: positionAt(p.at, range) }))
  const slots = visible.map((p) => p.at)
  if (new Set(slots).size !== points.length) return
  const gaps = slots.slice(1).map((t, i) => t - slots[i])
  const largest = Math.max(...gaps)
  const target = slots.includes(range.frame)
    ? slots[gaps.indexOf(largest)] + Math.round(largest / 2)
    : range.frame
  const i = slots.findIndex((n) => n > target)
  if (i < 1 || target < range.start) return
  const at = normalized(target, range)
  const { x, y, zoom } = aimAt(visible, target)
  const next = [...points]
  next.splice(i, 0, {
    at,
    x: Math.round(x),
    y: Math.round(y),
    zoom: Math.round(zoom),
  })
  return { points: next, index: i }
}
