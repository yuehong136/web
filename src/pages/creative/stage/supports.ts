import { Quaternion, Vector3 } from 'three'
import {
  contactTime,
  type Contacts,
  type Grip,
  type ContactSide,
} from '@/api/creative-contacts'
import type { PerformanceTake } from '@/api/creative-performance'
import type { ActorSkin } from '@/pages/creative/stage/skin'
import type { Pose } from '@/pages/creative/stage/curves'

const Y = new Vector3(0, 1, 0),
  Z = new Vector3(0, 0, 1)
export const palmHeight = 0.148
const smooth = (v: number) => {
  const t = Math.min(1, Math.max(0, v))
  return t * t * (3 - 2 * t)
}
const prefix = (s: ContactSide) => (s === 'L' ? 'Left' : 'Right')
export function propOrigin(g: Grip) {
  return new Vector3(g.x, g.y, g.z).multiplyScalar(0.001)
}
export function footTarget(
  floor: NonNullable<Contacts['floor']>,
  side: ContactSide,
  f: number,
  height: number,
) {
  const row = floor[side]
  for (const [i, a] of row.entries()) {
    if (f < a.end)
      return {
        target: new Vector3(a.x / 1000, height, a.z / 1000),
        yaw: a.yaw,
        planted: true,
      }
    const b = row[i + 1]
    if (b && f < b.start) {
      const t = (f - a.end + 1) / (b.start - a.end + 1),
        u = smooth(t)
      return {
        target: new Vector3(
          (a.x + (b.x - a.x) * u) / 1000,
          height + (floor.clearance * Math.sin(Math.PI * t) ** 2) / 1000,
          (a.z + (b.z - a.z) * u) / 1000,
        ),
        yaw: a.yaw + (b.yaw - a.yaw) * u,
        planted: false,
      }
    }
  }
  throw new Error('invalid_rig')
}
const delta = (a: Vector3, b: Vector3) =>
  new Quaternion().setFromUnitVectors(a.normalize(), b.normalize())

// Rotate each link in world space, then write the parent-relative transforms. Keep the wrist/ankle orientation.
function solve(
  skin: ActorSkin,
  names: string[],
  target: Vector3,
  pole: Vector3,
  orientation: Quaternion,
) {
  const [upper, lower, end] = names.map((k) => skin.get(k))
  const a = skin.point(names[0]),
    b = skin.point(names[1]),
    c = skin.point(names[2])
  const x = a.distanceTo(b),
    y = b.distanceTo(c),
    d = target.clone().sub(a)
  if (Math.min(d.length(), x, y) < 1e-6) return
  const distance = Math.max(
    Math.abs(x - y) + 0.00001,
    Math.min(x + y - 0.00001, d.length()),
  )
  d.normalize()
  const along = (x * x - y * y + distance * distance) / (2 * distance)
  const tangent = pole.clone().addScaledVector(d, -d.dot(pole))
  if (tangent.length() < 1e-5) {
    tangent.copy(Math.abs(d.y) < 0.9 ? Y : Z)
    tangent.addScaledVector(d, -d.dot(tangent))
  }
  const elbow = d
    .clone()
    .multiplyScalar(along)
    .addScaledVector(
      tangent.normalize(),
      Math.sqrt(Math.max(0, x * x - along * along)),
    )
  const one = delta(b.clone().sub(a), elbow.clone()).multiply(
    upper.getWorldQuaternion(new Quaternion()),
  )
  const two = delta(c.sub(b), d.multiplyScalar(distance).sub(elbow)).multiply(
    lower.getWorldQuaternion(new Quaternion()),
  )
  upper.quaternion
    .copy(upper.parent!.getWorldQuaternion(new Quaternion()).invert())
    .multiply(one)
  lower.quaternion.copy(one.invert()).multiply(two)
  end.quaternion.copy(two.invert()).multiply(orientation)
}

export function palm(skin: ActorSkin, key: string) {
  return skin.point(key + 'Index1').lerp(skin.point(key + 'Pinky1'), 0.42)
}
function sole(skin: ActorSkin, name: string) {
  return ['Hips', name + 'UpLeg', name + 'Leg', name + 'Foot'].reduce(
    (h, k) => h + skin.base.get(k)!.y,
    0,
  )
}
export type Residuals = { L?: number; R?: number; grasp?: number }
export function supportPose(
  skin: ActorSkin,
  take: PerformanceTake,
  p: Pose,
  frame: number,
) {
  const data = take.contacts,
    errors: Residuals = {}
  if (!data) return errors
  const f = contactTime(data, frame)
  const fl = data.floor,
    g = data.grasp
  if (fl) {
    const bias = skin.soleOffset
    const root = skin.get('Hips')
    root.position.y = skin.base.get('Hips')!.y
    let dy = Math.min(bias.L, bias.R) + p.rise / 100
    const legs = (['L', 'R'] as const).map((side) => {
      const key = prefix(side)
      const chain = [key + 'UpLeg', key + 'Leg', key + 'Foot']
      const { target, yaw, planted } = footTarget(
        fl,
        side,
        f,
        sole(skin, key) + bias[side],
      )
      const hip = skin.point(chain[0])
      const extent =
        skin.base.get(chain[1])!.length() +
        skin.base.get(chain[2])!.length() -
        0.0015
      const radius =
        extent ** 2 - (hip.x - target.x) ** 2 - (hip.z - target.z) ** 2
      dy = Math.min(dy, target.y + Math.sqrt(Math.max(0, radius)) - hip.y)
      return {
        side,
        chain,
        target,
        planted,
        q: new Quaternion().setFromAxisAngle(Y, (yaw * Math.PI) / 180),
      }
    })
    root.position.y += Math.max(-0.23, dy)
    for (const { side, chain, target, q, planted } of legs) {
      solve(skin, chain, target, Z.clone().applyQuaternion(q), q)
      if (planted) errors[side] = skin.point(chain[2]).distanceTo(target) * 1000
    }
  }
  if (g && g.start < f && f < g.end) {
    const key = prefix(g.side)
    const w = Math.min(
      smooth((f - g.start) / (g.touch - g.start)),
      smooth((g.end - f) / (g.end - g.lift)),
    )
    const wrist = key + 'Hand',
      chain = [key + 'Arm', key + 'ForeArm', wrist]
    const anchor = propOrigin(g).addScaledVector(Y, -palmHeight)
    const goal = skin
      .point(wrist)
      .addScaledVector(anchor.clone().sub(palm(skin, wrist)), w)
    solve(
      skin,
      chain,
      goal,
      skin.point(chain[1]).sub(skin.point(chain[0])),
      skin.get(wrist).getWorldQuaternion(new Quaternion()),
    )
    if (f >= g.touch && f <= g.lift)
      errors.grasp = palm(skin, wrist).distanceTo(anchor) * 1000
  }
  return errors
}
export function heldProp(
  skin: ActorSkin,
  data: Contacts,
  g: Grip,
  p: Pose,
  frame: number,
) {
  const f = contactTime(data, frame)
  if (f < g.lift) return propOrigin(g)
  const amount = g.end ? smooth((f - g.lift) / (g.end - g.lift)) : 1
  const target = palm(skin, prefix(g.side) + 'Hand')
    .addScaledVector(Y, palmHeight)
    .addScaledVector(new Vector3(p.orbX, p.float, p.orbZ), amount / 100)
  return target
}
