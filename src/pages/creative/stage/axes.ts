import {
  action,
  channels,
  controls,
  lights,
  views,
  type Channel,
  type Joint,
  type MotionScope,
  type MotionWindow,
  type PerformanceTake,
} from '@/api/creative-performance'
import { at, bound, effectiveKeys } from '@/pages/creative/stage/curves'
import { FPS } from '@/pages/creative/timeline'

const arm = (suffix: 'L' | 'R') =>
  action.filter(
    (c) => c.endsWith(suffix) && !/^(stride|stance|knee|heel)/.test(c),
  )
const leg = (suffix: 'L' | 'R') =>
  action.filter(
    (c) => c.endsWith(suffix) && /^(stride|stance|knee|heel)/.test(c),
  )
// The control that turns each joint when it is picked in the picture.
export const articulation: Record<Joint, Channel> = {
  LeftHand: 'wristL',
  LeftForeArm: 'bendL',
  LeftArm: 'liftL',
  LeftShoulder: 'clavicleL',
  LeftUpLeg: 'strideL',
  LeftLeg: 'kneeL',
  LeftFoot: 'heelL',
  RightHand: 'wristR',
  RightForeArm: 'bendR',
  RightArm: 'liftR',
  RightShoulder: 'clavicleR',
  RightUpLeg: 'strideR',
  RightLeg: 'kneeR',
  RightFoot: 'heelR',
  Hips: 'turn',
  Spine2: 'twist',
  Neck: 'nod',
  Head: 'look',
  Pony: 'pony',
  Scarf: 'silk',
}
export const groups = {
  pgTorso: ['turn', 'shift', 'depth', 'rise', 'bow', 'lean', 'twist'],
  pgGaze: ['look', 'nod', 'tilt'],
  pgArmL: arm('L'),
  pgArmR: arm('R'),
  pgLegL: leg('L'),
  pgLegR: leg('R'),
  pgDetail: ['pony', 'silk', 'orb', 'float', 'orbX', 'orbZ'],
  pgFraming: views,
  pgLight: lights,
} satisfies Record<string, readonly Channel[]>
export type Group = keyof typeof groups
export const groupNames = Object.keys(groups) as Group[]
export const actors = groupNames.filter(
  (g) => g !== 'pgLight' && g !== 'pgFraming',
)
export const optics: Group[] = ['pgFraming', 'pgLight']
export const channelsOf = (g: Group): readonly Channel[] => groups[g]
export const groupOf = (ch: Channel) =>
  groupNames.find((g) => channelsOf(g).includes(ch))!
export const laneName = (c: Channel) => `pgC${c}` as const
export const jointName = (j: Joint) => `pgJ${j}` as const
export const unit = (key: Channel) =>
  key === 'lens'
    ? 'mm'
    : [
          'shift',
          'depth',
          'rise',
          'pan',
          'distance',
          'target',
          'float',
          'orbX',
          'orbZ',
        ].includes(key)
      ? 'cm'
      : ['power', 'edge', 'gripR', 'gripL'].includes(key)
        ? '%'
        : '°'
export const display = (key: Channel, value: number) =>
  Math.round(value) + unit(key)
export const pos = (frame: number, frames: number) =>
  bound(frame / Math.max(1, frames - 1), 0, 1) * 100
export const level = (lane: Channel, value: number) => {
  const [lo, hi] = controls[lane]
  return ((hi - value) * 100) / (hi - lo)
}
export function curve(take: PerformanceTake, lane: Channel) {
  const n = Math.min(384, Math.max(1, take.frames - 1))
  const points = new Set<number>()
  for (let i = 0; i <= n; i++)
    points.add(Math.round((i * (take.frames - 1)) / n))
  for (const key of effectiveKeys(take, lane)) {
    points.add(key.frame)
    if (key.frame > 0) points.add(key.frame - 1)
  }
  for (const w of take.pickups ?? [])
    if (w.tracks[lane]) {
      for (const f of [w.start - 1, w.start, w.end - 1, w.end])
        if (f >= 0 && f < take.frames) points.add(f)
    }
  const path = Array.from(points)
    .sort((a, b) => a - b)
    .map((frame) =>
      [
        pos(frame, take.frames).toFixed(3),
        level(lane, at(take, lane, frame)).toFixed(3),
      ].join(','),
    )
  if (take.frames === 1) path.push('100,' + level(lane, at(take, lane, 0)))
  return path.join(' ')
}
export function secondAt(
  frame: number,
  frames: number,
  offset = 0,
): MotionWindow {
  const start = Math.floor((frame + offset) / FPS) * FPS - offset
  return { start: Math.max(0, start), end: Math.min(frames, start + FPS) }
}
export function between(a: number, b: number, frames: number): MotionWindow {
  return {
    start: bound(Math.min(a, b), 0, frames - 1),
    end: bound(Math.max(a, b) + 1, 1, frames),
  }
}
export function writable(
  take: PerformanceTake,
  selection: readonly Channel[],
  window: MotionWindow | null,
) {
  const allowed = channels.filter(
    (k) => selection.includes(k) && !take.pins.includes(k),
  )
  if (!window) return allowed
  return allowed.filter(
    (k) =>
      !take.pickups?.some(
        (p) =>
          p.tracks[k] &&
          window.start < p.end &&
          window.end > p.start &&
          (window.start !== p.start || window.end !== p.end),
      ),
  )
}
export function scopeFor(keys: readonly Channel[]): MotionScope {
  if (keys.every((k) => channelsOf('pgLight').includes(k))) return 'light'
  if (keys.every((k) => channelsOf('pgFraming').includes(k))) return 'camera'
  return keys.every((k) => action.includes(k)) ? 'action' : 'scene'
}
