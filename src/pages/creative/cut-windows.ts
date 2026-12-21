import type { Delta } from '@/api/creative-team'
import type { Span } from './screening-model'
import { FPS } from './timeline'

// Symmetric difference per placement, then union. This compares who occupies
// each frame, not pixel identity: moving one cut produces one window, not two.
export function cutWindows(items: Delta['items'], frames: number): Span[] {
  const spans: Span[] = []
  const add = (start: number, edge: number) => {
    const end = Math.min(frames, edge)
    if (end > start) spans.push({ start, end })
  }
  for (const { before: a, after: b, old_frames: x, frames: y } of items) {
    if (a === null) {
      if (b !== null) add(b, b + y)
    } else if (b === null) add(a, a + x)
    else if (a + x <= b || b + y <= a) {
      add(a, a + x)
      add(b, b + y)
    } else {
      add(Math.min(a, b), Math.max(a, b))
      add(Math.min(a + x, b + y), Math.max(a + x, b + y))
    }
  }
  const result: Span[] = []
  for (const next of spans.sort((a, b) => a.start - b.start)) {
    const prev = result.at(-1)
    if (prev && next.start <= prev.end) prev.end = Math.max(prev.end, next.end)
    else result.push(next)
  }
  return result
}

export function withHandles(span: Span, frames: number) {
  return {
    start: Math.max(0, span.start - FPS / 2),
    end: Math.min(frames, span.end + FPS / 2),
  }
}
