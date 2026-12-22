import type { PerspectiveCamera, Vector3 } from 'three'
import type {
  Channel,
  Joint,
  MotionWindow,
  PerformanceTake,
} from '@/api/creative-performance'
import { groupOf } from '@/pages/creative/stage/axes'
import { keyed } from '@/pages/creative/stage/curves'
import { pickupReport } from '@/pages/creative/stage/junctions'

export const digits = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const
export type Digit = (typeof digits)[number]
export type Hand = 'LeftHand' | 'RightHand'
export function isHand(joint: Joint): joint is Hand {
  return joint === 'LeftHand' || joint === 'RightHand'
}
export type Inspection = {
  joint: Joint
  zoom: number
  hideProp?: boolean
  gauge?: { finger: Digit; showProp: boolean; bones: boolean }
}

export function propHidden(d: Inspection) {
  return d.gauge ? !d.gauge.showProp : !!d.hideProp
}

export type Pair = {
  clip: string
  offer?: string
  saved?: { base: string; id: string }
  span?: MotionWindow
  detail?: Inspection
  full?: boolean
}

export function comparisonLayout(
  keys: Channel[],
  request: true | 'detail' | 'wipe' | 'full',
) {
  return (
    request === 'full' ||
    (request === true && keys.some((k) => groupOf(k) === 'pgFraming'))
  )
}

// WebGL viewport coordinates start at the bottom left.
export function inspectionRegions(width: number, height: number) {
  const x = Math.ceil(width / 2),
    y = Math.floor(height / 2)
  return width < height
    ? ({ before: [0, y, width, height - y], after: [0, 0, width, y] } as const)
    : ({ before: [0, 0, x, height], after: [x, 0, width - x, height] } as const)
}

const targets = {
  pgGaze: 'Head',
  pgArmL: 'LeftHand',
  pgArmR: 'RightHand',
  pgLegL: 'LeftFoot',
  pgLegR: 'RightFoot',
  pgTorso: 'Spine2',
} as const

export function follow(keys: Channel[], fallback: Joint): Joint {
  for (const k of keys) {
    if (k === 'pony') return 'Pony'
    if (k === 'silk') return 'Scarf'
    const region = groupOf(k)
    if (region in targets) return targets[region as keyof typeof targets]
  }
  return fallback
}

// A single camera for both views. Use the same distance and orientation
// for every joint. Never write measurements back to the shot camera.
export function inspectCamera(
  camera: PerspectiveCamera,
  rotation: PerspectiveCamera['quaternion'],
  center: Vector3,
  aspect: number,
  zoom: number,
) {
  camera.quaternion.copy(rotation)
  camera.aspect = aspect
  const extent = 0.54 / Math.min(1, aspect)
  camera.position.set(0, 0, 1.25).applyQuaternion(rotation).add(center)
  camera.fov = (2 * Math.atan(extent / 2.5 / zoom) * 180) / Math.PI
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

export function underlying(take: PerformanceTake, span?: MotionWindow) {
  if (!span) return undefined
  const rest = take.pickups?.filter(
    (p) => p.start !== span.start || p.end !== span.end,
  )
  if (!rest || rest.length === take.pickups?.length) return undefined
  const original = { ...take }
  if (rest.length) original.pickups = rest
  else delete original.pickups
  return original
}

export function pickupAt(
  take: PerformanceTake,
  frame: number,
  selected: MotionWindow | null,
  lane: Channel,
) {
  const picks = take.pickups
  const now = picks?.filter((p) => p.start <= frame && frame < p.end)
  const part =
    (selected &&
      picks?.find(
        (p) => p.start === selected.start && p.end === selected.end,
      )) ??
    now?.find((p) => p.tracks[lane]) ??
    now?.[0] ??
    picks?.toSorted(
      (a, b) =>
        Math.min(Math.abs(a.start - frame), Math.abs(a.end - 1 - frame)) -
        Math.min(Math.abs(b.start - frame), Math.abs(b.end - 1 - frame)),
    )[0]
  if (!part) return
  const span = { start: part.start, end: part.end }
  const base = underlying(take, span)
  if (!base) return
  const keys = keyed(part.tracks)
  return { span, keys, peak: pickupReport(base, take, span, keys).peak }
}
