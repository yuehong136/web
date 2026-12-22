import {
  performanceSchema,
  type PerformanceTake,
  type MotionWindow,
  type Channel,
  type Tracks,
  type Keyframe,
} from '@/api/creative-performance'
import {
  at,
  activePickup,
  removeKeys,
  rowAt,
  setKeys,
  moveKey,
  type Pose,
} from '@/pages/creative/stage/curves'
import { EditError } from '@/pages/creative/timeline'
import { writable } from '@/pages/creative/stage/axes'

export function inside(w: MotionWindow | null, f: number) {
  return !w || (w.start <= f && f < w.end)
}
// Copy only the requested span. Base keys on either side must keep their original
// interpolation, even for a smooth curve crossing the entire selection.
function prepare(
  take: PerformanceTake,
  w: MotionWindow | null,
  keys: Channel[],
  frame: number,
) {
  if (!w) return take
  if (
    !inside(w, frame) ||
    !inside({ start: 0, end: take.frames }, w.start) ||
    w.end > take.frames
  )
    throw new EditError('performance_outside')
  if (writable(take, keys, w).length !== keys.length)
    throw new EditError('performance_overlap')
  const list = take.pickups ?? []
  const same = list.find((v) => v.start === w.start && v.end === w.end)
  const tracks: Tracks = { ...same?.tracks }
  let newTrack = false
  for (const k of keys) {
    if (tracks[k]) continue
    newTrack = true
    const base = take.tracks[k] ?? []
    const copy = base.filter((key) => inside(w, key.frame))
    for (const frame of new Set([w.start, w.end - 1])) {
      if (copy.some((k) => k.frame === frame)) continue
      copy.push({
        frame,
        value: Math.round(at(take, k, frame)),
        ease: base.findLast((p) => p.frame < frame)?.ease ?? 'smooth',
      })
    }
    tracks[k] = copy.sort((a, b) => a.frame - b.frame)
  }
  if (!newTrack) return take
  const part = { start: w.start, end: w.end, tracks }
  return {
    ...take,
    pickups: same ? list.map((p) => (p === same ? part : p)) : [...list, part],
  }
}
function validated(t: PerformanceTake) {
  if (!performanceSchema.safeParse(t).success)
    throw new EditError('performance_key_limit')
  return t
}
export function writePose(
  take: PerformanceTake,
  window: MotionWindow | null,
  changes: Partial<Pose>,
  frame: number,
  ease?: Keyframe['ease'],
) {
  const keys = (Object.keys(changes) as Channel[]).filter(
    (k) => !take.pins.includes(k),
  )
  if (!keys.length) return take
  return validated(
    setKeys(prepare(take, window, keys, frame), changes, frame, ease),
  )
}
export function togglePoint(
  t: PerformanceTake,
  w: MotionWindow | null,
  k: Channel,
  f: number,
) {
  if (t.pins.includes(k)) return t
  if (!rowAt(t, k, f)?.some((p) => p.frame === f))
    return writePose(t, w, { [k]: at(t, k, f) }, f)
  return validated(removeKeys(prepare(t, w, [k], f), k, f))
}
export function shiftPoint(
  t: PerformanceTake,
  w: MotionWindow | null,
  k: Channel,
  from: number,
  to: number,
  value: number,
) {
  if (
    t.pins.includes(k) ||
    !inside(w, from) ||
    !inside(w, to) ||
    !rowAt(t, k, from)?.some((p) => p.frame === from)
  )
    return t
  const base = prepare(t, w, [k], from)
  if (activePickup(base, k, from) !== activePickup(base, k, to)) return t
  const shifted = moveKey(base, k, from, to)
  if (from !== to && shifted === base) return t
  return validated(setKeys(shifted, { [k]: value }, to))
}
