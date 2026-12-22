import {
  action,
  type Channel,
  type PerformanceTake,
} from '@/api/creative-performance'
import { at, clipTake } from '@/pages/creative/stage/curves'
import { writePose } from '@/pages/creative/stage/pickup'
import type { Segment } from '@/pages/creative/timeline'

export type CutEnd = 'in' | 'out'

export function boundary(
  active: PerformanceTake,
  adjacent: Segment | undefined,
  edge: CutEnd,
) {
  if (!adjacent) return
  const other = clipTake(adjacent.clip, adjacent.asset)
  if (!other || other.rig !== active.rig) return
  const length = Math.min(12, Math.floor(active.frames / 2))
  const left = edge === 'in'
  const span = left
    ? { start: 0, end: length }
    : { start: active.frames - length, end: active.frames }
  const frame = left ? 0 : active.frames - 1
  const previous = left ? other.frames - 1 : 0
  const differences = action.flatMap((key) => {
    const from = at(active, key, frame),
      to = at(other, key, previous)
    if (Math.abs(from - to) <= 0.500001) return []
    const blocked =
      length < 3 ||
      active.pins.includes(key) ||
      (['float', 'orb', 'orbX', 'orbZ'].includes(key) &&
        active.prop !== other.prop) ||
      active.pickups?.some(
        (p) => p.start < span.end && span.start < p.end && !!p.tracks[key],
      )
    return [{ key, from, to, blocked: !!blocked }]
  })
  const available = differences.filter((d) => !d.blocked)
  return {
    differences,
    available,
    span,
    frame,
    edge,
    title: adjacent.shot.title,
  }
}
export type Seam = NonNullable<ReturnType<typeof boundary>>
export function align(t: PerformanceTake, seam: Seam, selected: Channel[]) {
  const values = seam.available.filter((d) => selected.includes(d.key))
  if (!values.length) return t
  return writePose(
    t,
    seam.span,
    Object.fromEntries(values.map((d) => [d.key, d.to])),
    seam.frame,
    'smooth',
  )
}
