import type { Clip } from '@/api/creative-document'
import {
  type Channel,
  type Keyframe,
  type MotionReceipt,
  type PerformanceTake,
  type Tracks,
  channels,
  controls,
  performanceSchema,
  validTracks,
} from '@/api/creative-performance'

export const bound = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(v, max))
export function emptyTake(frames: number): PerformanceTake {
  return {
    version: 'performance/1',
    rig: 'lan/1',
    frames,
    look: {
      palette: 'jade',
      scarf: true,
      armor: true,
      height: 100,
      shoulders: 100,
      face: 100,
      hair: 100,
    },
    set: 'terrace',
    prop: 'left',
    bind: {},
    pins: [],
    tracks: {},
  }
}
export function sample(keys: Keyframe[] | undefined, f: number, fallback = 0) {
  if (!keys?.length) return fallback
  if (f <= keys[0].frame) return keys[0].value
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1],
      b = keys[i]
    if (f >= b.frame) continue
    if (a.ease === 'hold') return a.value
    const t = (f - a.frame) / (b.frame - a.frame)
    return (
      a.value +
      (b.value - a.value) * (a.ease === 'smooth' ? t * t * (3 - 2 * t) : t)
    )
  }
  return keys[keys.length - 1].value
}
export function at(source: PerformanceTake, key: Channel, f: number) {
  return sample(source.tracks[key], f, controls[key][2])
}
export type Pose = Record<Channel, number>
export function evaluate(source: PerformanceTake, f: number): Pose {
  const pose = {} as Pose
  for (const key of channels) pose[key] = at(source, key, f)
  return pose
}
export function keyed(tracks: Tracks) {
  return channels.filter((c) => tracks[c]?.length)
}
export function setKeys(
  source: PerformanceTake,
  changes: Partial<Pose>,
  frame: number,
  ease?: Keyframe['ease'],
) {
  const tracks = { ...source.tracks }
  for (const channel of channels) {
    const v = changes[channel]
    if (v === undefined || source.pins.includes(channel)) continue
    const [min, max] = controls[channel]
    const keys = tracks[channel] ?? []
    const k = keys.find((x) => x.frame === frame)
    const value = bound(Math.round(v), min, max)
    tracks[channel] = [
      ...keys.filter((x) => x !== k),
      { frame, value, ease: ease ?? k?.ease ?? 'smooth' },
    ].sort((a, b) => a.frame - b.frame)
  }
  return { ...source, tracks }
}
export function removeKeys(
  source: PerformanceTake,
  channel: Channel,
  frame?: number,
) {
  const keys = source.tracks[channel]
  if (!keys || source.pins.includes(channel)) return source
  const tracks = { ...source.tracks }
  const rest = frame === undefined ? [] : keys.filter((k) => k.frame !== frame)
  if (rest.length) tracks[channel] = rest
  else delete tracks[channel]
  return { ...source, tracks }
}
export function moveKey(
  source: PerformanceTake,
  key: Channel,
  from: number,
  to: number,
) {
  const keys = source.tracks[key]
  if (
    source.pins.includes(key) ||
    !keys ||
    from === to ||
    !keys.some((k) => k.frame === from) ||
    keys.some((k) => k.frame === to) ||
    to < 0 ||
    to >= source.frames
  )
    return source
  const next = keys
    .map((k) => (k.frame === from ? { ...k, frame: to } : k))
    .sort((a, b) => a.frame - b.frame)
  return { ...source, tracks: { ...source.tracks, [key]: next } }
}
export function pin(source: PerformanceTake, key: Channel) {
  return {
    ...source,
    pins: source.pins.includes(key)
      ? source.pins.filter((c) => c !== key)
      : [...source.pins, key],
  }
}
export function overlay(
  source: PerformanceTake,
  patch: MotionReceipt['patch'],
): PerformanceTake | null {
  if (!patch || source.pins.some((k) => patch.tracks[k])) return null
  const draft = { ...source, tracks: { ...source.tracks, ...patch.tracks } }
  return performanceSchema.safeParse(draft).success ? draft : null
}
// Retime only when a different duration arrives through an exchange. Last value wins on a collapsed frame.
export function fitTake(source: PerformanceTake, frames: number) {
  if (source.frames === frames) return source
  const tracks: Tracks = {}
  for (const key of keyed(source.tracks)) {
    const map = new Map<number, Keyframe>()
    for (const k of source.tracks[key]!) {
      const frame = Math.round(
        (k.frame * (frames - 1)) / Math.max(1, source.frames - 1),
      )
      map.set(frame, { ...k, frame })
    }
    tracks[key] = Array.from(map.values())
  }
  return { ...source, frames, tracks }
}
// A cut keeps the original frame values at both boundaries. Extending an end holds its last pose.
// Clipped smooth segments get two internal samples where space permits to keep timing close.
export function windowTake(
  clip: Clip,
  from: number,
  to: number,
): Pick<Clip, 'performance'> {
  if (!clip.performance) return {}
  const source = fitTake(clip.performance, clip.frames)
  if (from === 0 && to === clip.frames) return { performance: source }
  const tracks: Tracks = {}
  const extra: Array<[Channel, Keyframe]> = []
  for (const channel of keyed(source.tracks)) {
    const row = source.tracks[channel]!
    const keep = row.filter((k) => k.frame >= from && k.frame < to)
    for (const f of new Set([from, to - 1])) {
      const a = row.findLast((k) => k.frame < f)
      const b = row.find((k) => k.frame > f)
      if (!a || !b || row.some((k) => k.frame === f)) continue
      keep.push({ frame: f, value: Math.round(sample(row, f)), ease: a.ease })
      if (a.ease === 'smooth') {
        const l = Math.max(a.frame, from),
          r = Math.min(b.frame, to - 1)
        for (const t of [1 / 3, 2 / 3]) {
          const i = Math.round(l + (r - l) * t)
          if (i > l && i < r)
            extra.push([
              channel,
              {
                frame: i - from,
                value: Math.round(sample(row, i)),
                ease: 'linear',
              },
            ])
        }
      }
    }
    if (!keep.length)
      keep.push({
        frame: from,
        value: Math.round(sample(row, from)),
        ease: 'hold',
      })
    tracks[channel] = keep
      .map((k) => ({ ...k, frame: k.frame - from }))
      .sort((a, b) => a.frame - b.frame)
  }
  let budget = 512 - Object.values(tracks).reduce((n, v) => n + v.length, 0)
  for (const [channel, key] of extra) {
    const row = tracks[channel]!
    if (
      budget > 0 &&
      row.length < 120 &&
      !row.some((k) => k.frame === key.frame)
    ) {
      row.push(key)
      row.sort((a, b) => a.frame - b.frame)
      budget--
    }
  }
  return { performance: { ...source, tracks, frames: to - from } }
}
export function keyCount(take: PerformanceTake) {
  return validTracks(take.tracks, take.frames)
    ? Object.values(take.tracks).reduce((n, v) => n + v.length, 0)
    : Infinity
}
