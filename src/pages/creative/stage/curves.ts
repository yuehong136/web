import { contactCut } from '@/api/creative-contacts'
import type { Asset, Clip } from '@/api/creative-document'
import {
  type Channel,
  type Keyframe,
  type MotionReceipt,
  type MotionWindow,
  type Pickup,
  type PerformanceTake,
  type Tracks,
  channels,
  controls,
  performanceSchema,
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
export function activePickup(source: PerformanceTake, key: Channel, f: number) {
  return source.pickups?.find((p) => p.start <= f && f < p.end && p.tracks[key])
}
export function rowAt(source: PerformanceTake, key: Channel, f: number) {
  return (activePickup(source, key, f) ?? source).tracks[key]
}
export function effectiveKeys(source: PerformanceTake, key: Channel) {
  const base = source.tracks[key] ?? []
  if (!source.pickups) return base
  return [
    ...base.filter((k) => !activePickup(source, key, k.frame)),
    ...source.pickups.flatMap((p) => p.tracks[key] ?? []),
  ].sort((a, b) => a.frame - b.frame)
}
export function used(source: PerformanceTake) {
  return channels.filter(
    (k) => source.tracks[k] || source.pickups?.some((p) => p.tracks[k]),
  )
}
function consolidate(
  source: PerformanceTake,
  pickups: Pickup[],
): PerformanceTake {
  const take = { ...source }
  if (pickups.length) take.pickups = pickups
  else delete take.pickups
  return take
}
function writeRow(
  source: PerformanceTake,
  key: Channel,
  frame: number,
  keys: Keyframe[],
) {
  const part = activePickup(source, key, frame)
  const tracks = { ...(part ?? source).tracks }
  if (keys.length) tracks[key] = keys
  else delete tracks[key]
  if (!part) return { ...source, tracks }
  return consolidate(
    source,
    (source.pickups ?? []).flatMap((p) =>
      p !== part ? [p] : Object.keys(tracks).length ? [{ ...p, tracks }] : [],
    ),
  )
}
export function omitPickup(
  source: PerformanceTake,
  area: MotionWindow,
  key?: Channel,
) {
  return consolidate(
    source,
    (source.pickups ?? []).flatMap((p) => {
      if (area.start !== p.start || area.end !== p.end) return [p]
      const tracks = { ...p.tracks }
      for (const k of keyed(tracks))
        if ((!key || key === k) && !source.pins.includes(k)) delete tracks[k]
      return Object.keys(tracks).length ? [{ ...p, tracks }] : []
    }),
  )
}
export function at(source: PerformanceTake, key: Channel, f: number) {
  return sample(rowAt(source, key, f), f, controls[key][2])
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
  let take = source
  for (const channel of channels) {
    const v = changes[channel]
    if (v === undefined || source.pins.includes(channel)) continue
    const [min, max] = controls[channel]
    const keys = rowAt(take, channel, frame) ?? []
    const k = keys.find((x) => x.frame === frame)
    const value = bound(Math.round(v), min, max)
    const next: Keyframe[] = [
      ...keys.filter((x) => x !== k),
      { frame, value, ease: ease ?? k?.ease ?? 'smooth' },
    ]
    take = writeRow(
      take,
      channel,
      frame,
      next.sort((a, b) => a.frame - b.frame),
    )
  }
  return take
}
export function removeKeys(
  source: PerformanceTake,
  channel: Channel,
  frame?: number,
) {
  if (source.pins.includes(channel)) return source
  if (frame === undefined) {
    const tracks = { ...source.tracks }
    delete tracks[channel]
    let take = { ...source, tracks }
    for (const part of source.pickups ?? [])
      take = omitPickup(take, part, channel)
    return take
  }
  const row = rowAt(source, channel, frame)
  return row
    ? writeRow(
        source,
        channel,
        frame,
        row.filter((k) => k.frame !== frame),
      )
    : source
}
export function moveKey(
  source: PerformanceTake,
  key: Channel,
  from: number,
  to: number,
) {
  const keys = rowAt(source, key, from)
  if (
    source.pins.includes(key) ||
    !keys ||
    activePickup(source, key, from) !== activePickup(source, key, to) ||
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
  return writeRow(source, key, from, next)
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
  const { window, tracks } = patch
  const parts = source.pickups ?? []
  let draft = source
  if (window) {
    const part = parts.find(
      (p) => p.start === window.start && p.end === window.end,
    )
    draft = consolidate(
      source,
      part
        ? parts.map((p) =>
            p !== part ? p : { ...p, tracks: { ...p.tracks, ...tracks } },
          )
        : [...parts, { ...window, tracks }],
    )
  } else {
    for (const k of keyed(tracks)) draft = removeKeys(draft, k)
    draft = { ...draft, tracks: { ...draft.tracks, ...tracks } }
  }
  if (patch.contacts) draft = { ...draft, contacts: patch.contacts }
  return performanceSchema.safeParse(draft).success ? draft : null
}

function mapPickups(
  source: PerformanceTake,
  frames: number,
  project: (at: number) => number,
): Pickup[] {
  const parts: Pickup[] = []
  for (const pick of source.pickups ?? []) {
    const start = bound(project(pick.start), 0, frames),
      end = bound(project(pick.end), 0, frames)
    if (start >= end) continue
    const part = parts.find((p) => p.start === start && p.end === end) ?? {
      start,
      end,
      tracks: {} as Tracks,
    }
    if (!parts.includes(part)) parts.push(part)
    for (const k of keyed(pick.tracks)) {
      const keys = pick.tracks[k]!
      const dest = new Map<number, Keyframe>()
      for (const key of keys) {
        const frame = bound(project(key.frame), start, end - 1)
        dest.set(frame, { ...key, frame })
      }
      // Sample the retained side of a split inside a pickup.
      for (const frame of [start, end - 1]) {
        const original = keys.findLast((v) => project(v.frame) <= frame)
        const next = keys.find((v) => project(v.frame) >= frame)
        if (
          original &&
          next &&
          project(original.frame) < frame &&
          project(next.frame) > frame
        ) {
          const ordered = keys.map((x) => ({ ...x, frame: project(x.frame) }))
          dest.set(frame, {
            ...original,
            frame,
            value: Math.round(sample(ordered, frame)),
          })
        }
      }
      part.tracks[k] = Array.from(dest.values()).sort(
        (a, b) => a.frame - b.frame,
      )
    }
  }
  return parts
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
  return consolidate(
    {
      ...source,
      frames,
      tracks,
      ...contactCut(source.contacts, source.frames, frames, (f) =>
        Math.round((f * (source.frames - 1)) / Math.max(1, frames - 1)),
      ),
    },
    mapPickups(source, frames, (n) => Math.round((n * frames) / source.frames)),
  )
}
// Adopted renders have an immutable source clock. Keep it intact while
// trimming, and derive a local motion window for editing or a new take.
export function hasSourceRange(clip: Clip, asset?: Asset) {
  return !!(
    asset?.origin.kind === 'performance' &&
    asset.origin.clip_id === clip.id &&
    clip.performance &&
    clip.performance.frames === asset.properties.frames &&
    clip.in_frame + clip.frames <= asset.properties.frames
  )
}

export function clipTake(clip: Clip, asset?: Asset) {
  const source = clip.performance
  if (!source) return
  if (source.frames === clip.frames) return source
  if (!hasSourceRange(clip, asset)) return fitTake(source, clip.frames)
  return windowTake(
    { ...clip, frames: source.frames },
    clip.in_frame,
    clip.in_frame + clip.frames,
  ).performance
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
  const parts = mapPickups(source, to - from, (n) => n - from)
  let budget =
    512 -
    parts.reduce((n, p) => n + points(p.tracks), 0) -
    Object.values(tracks).reduce((n, v) => n + v.length, 0)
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
  return {
    performance: consolidate(
      {
        ...source,
        tracks,
        frames: to - from,
        ...contactCut(
          source.contacts,
          source.frames,
          to - from,
          (f) => from + f,
        ),
      },
      parts,
    ),
  }
}
function points(tracks: Tracks) {
  return Object.values(tracks).reduce((n, v) => n + v.length, 0)
}
export function keyCount(take: PerformanceTake) {
  return performanceSchema.safeParse(take).success
    ? points(take.tracks) +
        (take.pickups ?? []).reduce((n, p) => n + points(p.tracks), 0)
    : Infinity
}
