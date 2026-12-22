import type {
  Channel,
  MotionWindow,
  PerformanceTake,
} from '@/api/creative-performance'
import { at } from '@/pages/creative/stage/curves'

export function jointsAtCut(
  span: MotionWindow | null | undefined,
  frames: number,
) {
  if (!span || span.end - span.start < 3) return []
  return [span.start, span.end - 1].filter((n) => n > 0 && n < frames - 1)
}

// Measure the final overlay, including older pickups. Retain sub-unit changes in
// the span count even if both values have the same rounded display label.
export function pickupReport(
  before: PerformanceTake,
  after: PerformanceTake,
  span: MotionWindow,
  keys: Channel[],
) {
  const cuts = jointsAtCut(span, before.frames)
  const mismatches = cuts.filter((f) =>
    keys.some((k) => Math.abs(at(before, k, f) - at(after, k, f)) > 0.500001),
  )
  let count = 0,
    first: number | undefined,
    last: number | undefined,
    peak = span.start,
    largest = 0
  for (let f = span.start; f < span.end; f++) {
    let changed = 0
    for (const key of keys)
      changed = Math.max(
        changed,
        Math.abs(at(after, key, f) - at(before, key, f)),
      )
    if (changed <= 1e-6) continue
    count++
    first ??= f
    last = f
    if (changed > largest) {
      peak = f
      largest = changed
    }
  }
  return { count, first, last, peak, cuts, mismatches }
}
