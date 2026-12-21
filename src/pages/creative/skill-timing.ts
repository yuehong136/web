import { sameFraming, type SkillCamera } from '@/api/creative-recipes'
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
export function insertPoint(
  points: Aim[],
  range: Window,
  hold?: SkillCamera['hold'],
) {
  if (points.length >= 8 || range.end - range.start <= points.length) return
  const visible = points.map((p) => ({ ...p, at: positionAt(p.at, range) }))
  const slots = visible.map((p) => p.at)
  if (new Set(slots).size !== points.length) return
  const blocked = hold ? (hold.edge === 'start' ? 0 : slots.length - 2) : -1
  const gaps = slots.slice(1).map((t, i) => (i === blocked ? 0 : t - slots[i]))
  const largest = Math.max(...gaps)
  if (largest < 2) return
  const inHold =
    blocked >= 0 &&
    range.frame > slots[blocked] &&
    range.frame < slots[blocked + 1]
  const target =
    slots.includes(range.frame) || inHold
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

// A fixed hold describes two identical poses. Count both boundary frames.
// Distribute the remaining frames over the authored motion without intermediate rounding.
// See frame_offsets() in the standalone Studio adapter shared by the API.
export function cameraOffsets({ points, hold }: SkillCamera, span: number) {
  if (!hold) return points.map((p) => Math.round((p.at * span) / 10000))
  if (hold.frames > span) return
  const lead = hold.edge === 'start'
  const anchor = points[lead ? 1 : points.length - 2].at
  const reserved = hold.frames - 1
  const travel = span - reserved
  return points.map(({ at }, i) => {
    if (!i) return 0
    if (i === points.length - 1) return span
    return lead
      ? reserved + Math.round(((at - anchor) * travel) / (10000 - anchor))
      : Math.round((at * travel) / anchor)
  })
}

// Canonical display times are local to this cut. Focusing, reframing or changing the
// preview range must not overwrite the authored timing of a reusable skill.
export function displayCurve(camera: SkillCamera, range: ShotRange) {
  if (!camera.hold) return camera.points
  const offsets = cameraOffsets(camera, range.end - range.start - 1)
  if (!offsets) return camera.points
  return camera.points.map((p, i) => ({
    ...p,
    at: normalized(range.start + offsets[i], range),
  }))
}

export function holdEdge(camera: SkillCamera, reverse = false) {
  if (!camera.hold) return
  const { edge, frames } = camera.hold
  return {
    frames,
    edge: reverse
      ? edge === 'start'
        ? ('end' as const)
        : ('start' as const)
      : edge,
  }
}

export function boundary(camera: SkillCamera) {
  return camera.hold
    ? camera.hold.edge === 'start'
      ? 1
      : camera.points.length - 2
    : -1
}

export function reframe(
  camera: SkillCamera,
  index: number,
  patch: Partial<Omit<Aim, 'at'>>,
) {
  const fixed = boundary(camera)
  const endpoint = camera.hold?.edge === 'start' ? 0 : camera.points.length - 1
  const linked = camera.hold && (index === endpoint || index === fixed)
  return {
    ...camera,
    points: camera.points.map((p, i) =>
      i === index || (linked && (i === fixed || i === endpoint))
        ? { ...p, ...patch, at: p.at }
        : p,
    ),
  }
}

export function holdCandidate(
  camera: SkillCamera,
  range: ShotRange,
): SkillCamera | undefined {
  const { points } = camera
  const n = points.length
  const duration = range.end - range.start
  if (camera.hold || duration < 3) return
  if (n >= 3) {
    for (const edge of ['end', 'start'] as const) {
      const i = edge === 'end' ? n - 2 : 0
      if (!sameFraming(points[i], points[i + 1])) continue
      const frames =
        positionAt(points[i + 1].at, range) -
        positionAt(points[i].at, range) +
        1
      if (frames >= 2 && frames < duration) {
        // Preserve every visible frame when turning protection on. Quantization of
        // the anchor itself must not move intermediate keys by a frame.
        const now = points.map((p) => ({
          ...p,
          at: normalized(positionAt(p.at, range), range),
        }))
        if (now.some((p, i) => i > 0 && now[i - 1].at >= p.at)) return
        return { ...camera, points: now, hold: { edge, frames } }
      }
    }
  }
  return addEndHold(camera, range, Math.min(12, duration - n + 1))
}

export function addEndHold(
  camera: SkillCamera,
  range: ShotRange,
  frames: number,
): SkillCamera | undefined {
  const { points } = camera
  const n = points.length
  const duration = range.end - range.start
  if (frames < 2 || frames >= duration) return
  if (n >= 3 && sameFraming(points[n - 1], points[n - 2])) {
    const result: SkillCamera = { ...camera, hold: { edge: 'end', frames } }
    const offsets = cameraOffsets(result, duration - 1)
    return offsets && new Set(offsets).size === n ? result : undefined
  }
  if (n >= 8 || duration - frames < n - 1) return
  // When adding a dedicated stop, leave room for all existing keys.
  const span = duration - 1
  const travel = duration - frames
  const motion = points.map((p, i) => {
    const frame = Math.round((p.at * travel) / 10000)
    const latest = travel - (n - 1 - i)
    const clamped = Math.max(i, Math.min(latest, frame))
    return { ...p, at: Math.round((10000 * clamped) / span) }
  })
  // Very close authored keys may collide after shortening the move. Do not merge them.
  if (motion.some((p, i) => i > 0 && motion[i - 1].at >= p.at)) return
  return {
    ...camera,
    hold: { edge: 'end', frames },
    points: [...motion, points[n - 1]],
  }
}

export function releaseHold(
  camera: SkillCamera,
  range: ShotRange,
): SkillCamera {
  const points = displayCurve(camera, range)
  return {
    tool: 'camera/1',
    points: points.some((p, i) => i > 0 && points[i - 1].at >= p.at)
      ? camera.points
      : points,
  }
}
