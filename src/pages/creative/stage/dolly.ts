import {
  controls,
  type Dolly,
  type MotionWindow,
  type PerformanceTake,
} from '@/api/creative-performance'
import { at } from '@/pages/creative/stage/curves'
import { writable } from '@/pages/creative/stage/axes'
import { jointsAtCut } from '@/pages/creative/stage/junctions'
import type { FrameScan } from '@/pages/creative/stage/composition'

type Block =
  | 'pgDollyWaiting'
  | 'pgDollyRange'
  | 'pgDollyFar'
  | 'framing_infeasible'
  | 'pgNoTracks'
  | 'pgNoCheck'
export type GateResult = {
  blocked?: Block
  guide?: Dolly
  suggest?: MotionWindow
  original?: number[]
}

export function dollyPlan(
  shot: PerformanceTake,
  span: MotionWindow | null,
  format: Dolly['format'],
  asset: string | undefined,
  scan?: FrameScan,
): GateResult {
  const aspect = format === 'wide' ? 16 / 9 : format === 'tall' ? 9 / 16 : 1
  if (
    !asset ||
    !scan ||
    scan.asset !== asset ||
    scan.take !== shot ||
    scan.aspect !== aspect
  )
    return { blocked: 'pgDollyWaiting' }
  const { minimum } = scan
  if (
    !scan.risks ||
    minimum.length !== shot.frames ||
    !minimum.every((v) => Number.isInteger(v) && v >= controls.distance[0])
  )
    return { blocked: 'pgNoCheck' }
  if (!writable(shot, ['distance'], span).length)
    return { blocked: 'pgNoTracks' }
  const from = span?.start ?? 0,
    to = span?.end ?? shot.frames
  const local = minimum.slice(from, to)
  if (local.length < 3 || shot.frames > 144) return { blocked: 'pgDollyRange' }
  if (local.some((n) => n > controls.distance[1]))
    return { blocked: 'pgDollyFar' }
  const fixed = (i: number) => Math.round(at(shot, 'distance', i)) >= minimum[i]
  if (span && jointsAtCut(span, shot.frames).some((f) => !fixed(f))) {
    // Suggest additional handles, never expand a selection implicitly.
    let start = from,
      end = to
    if (start > 0 && !fixed(start)) {
      while (start > 0 && !fixed(start)) start--
      const prior = start
      for (let f = start - 1; f >= Math.max(0, prior - 12) && fixed(f); f--)
        start = f
    }
    if (end < shot.frames && !fixed(end - 1)) {
      while (end < shot.frames && !fixed(end - 1)) end++
      const next = end
      for (let f = end; f < Math.min(shot.frames, next + 12) && fixed(f); f++)
        end = f + 1
    }
    const extend = { start, end }
    const possible =
      writable(shot, ['distance'], extend).length &&
      minimum.slice(start, end).every((n) => n <= controls.distance[1])
    return {
      blocked: 'framing_infeasible',
      suggest: possible ? extend : undefined,
    }
  }
  return {
    guide: { minimum_cm: local, format },
    original: local.map((_, i) => at(shot, 'distance', i + from)),
  }
}
