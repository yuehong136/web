import {
  controls,
  performanceSchema,
  type Keyframe,
  type PerformanceTake,
} from '@/api/creative-performance'
import { sample } from '@/pages/creative/stage/curves'
import type { Clearance } from '@/pages/creative/stage/prop-sweep'

export type Offset = 'orbX' | 'orbZ'
export type Route = { lane: Offset; keys: Keyframe[]; peak: number }

// Grow a soft lead-in and release around each obstacle. Solve a sparse
// editable curve and verify the actual interpolation at every rendered frame.
function path(needs: number[], sign: number): Keyframe[] {
  const floor = needs.map((v) => (v > 0 ? v * 100 + 0.3 : 0))
  const trace = floor.map((_, i) =>
    Math.ceil(
      Math.max(
        0,
        ...floor.map((v, j) =>
          v > 0 ? v + 0.7 - 0.65 * Math.max(0, Math.abs(i - j) - 2) : 0,
        ),
      ),
    ),
  )
  const make = (i: number): Keyframe => ({
    frame: i,
    value: trace[i],
    ease: 'smooth',
  })
  const keys = [make(0)]
  for (let start = 0; start < trace.length - 1;) {
    let end = trace.length - 1
    for (; end > start + 1; end--) {
      const row = [make(start), make(end)]
      let good = true
      for (let i = start + 1; i < end; i++) {
        const cm = sample(row, i)
        if (cm < floor[i] || Math.abs(cm - trace[i]) > 1.75) {
          good = false
          break
        }
      }
      if (good) break
    }
    keys.push(make(end))
    start = end
  }
  if (keys.length === 2 && keys[0].value === keys[1].value) keys.pop()
  return keys.map((k) => ({ ...k, value: k.value * sign }))
}

export function offsetTake(take: PerformanceTake, route: Route) {
  const { lane, keys } = route
  if (
    take.prop === 'off' ||
    !!take.contacts?.grasp ||
    take.pins.includes(lane) ||
    take.tracks[lane] ||
    take.pickups?.some((p) => p.tracks[lane])
  )
    return
  const next = { ...take, tracks: { ...take.tracks, [lane]: keys } }
  return performanceSchema.safeParse(next).success ? next : undefined
}

export function routes(take: PerformanceTake, check: Clearance): Route[] {
  if (!check.risk.length || take.frames > 144) return []
  const options: Route[] = []
  for (const lane of ['orbX', 'orbZ'] as const) {
    const sign = lane === 'orbX' && take.prop === 'right' ? -1 : 1
    const needs = lane === 'orbX' ? check.side : check.front
    if (
      needs.length !== take.frames ||
      !needs.every((v) => v >= 0 && Number.isFinite(v))
    )
      continue
    const keys = path(needs, sign)
    const peak = Math.max(...keys.map((k) => Math.abs(k.value)))
    if (!peak || peak > controls[lane][1]) continue
    if (needs.some((v, i) => v > 0 && sample(keys, i) * sign <= v * 100))
      continue
    const plan = { lane, keys, peak: sign * peak }
    if (offsetTake(take, plan)) options.push(plan)
  }
  return options
}
