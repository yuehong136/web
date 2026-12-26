import { Euler, Matrix3, Matrix4, Quaternion, Vector3 } from 'three'
import {
  type Channel,
  type Joint,
  controls,
  type PerformanceTake,
} from '@/api/creative-performance'
import { type Pose, bound, evaluate } from '@/pages/creative/stage/curves'
import {
  supportPose,
  heldProp,
  type Residuals,
} from '@/pages/creative/stage/supports'
import type { ActorSkin } from '@/pages/creative/stage/skin'

const rad = Math.PI / 180
type Side = 'L' | 'R'
type Arm = { upper: Quaternion; fore: Quaternion }
const sides = ['L', 'R'] as const
const X = new Vector3(1, 0, 0),
  Y = new Vector3(0, 1, 0),
  Z = new Vector3(0, 0, 1)
const rotation = (axis: Vector3, degrees: number) =>
  new Quaternion().setFromAxisAngle(axis, degrees * rad)
const half = (s: Side) => (s === 'L' ? 'Left' : 'Right')
export const handle = (s: Side) => (s === 'L' ? 'LeftHand' : 'RightHand')
const inverseOf = (q: Quaternion) => q.clone().invert()
// Normalize the flexion axis from the A pose. Local -Y follows the limb, +Z is forward flexion.
function axes(upper: Vector3, fore: Vector3): Arm {
  const x = fore.clone().cross(upper).normalize()
  const frame = (d: Vector3) => {
    const y = d.clone().normalize().negate()
    const z = x.clone().cross(y).normalize()
    return new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(x, y, z),
    )
  }
  return { upper: frame(upper), fore: frame(fore) }
}

export class Kinematics {
  private frames = {} as Record<Side, Arm>
  private ground = new Map<string, Vector3[]>()
  private last: PerformanceTake | null = null
  private heat: Joint | null = null
  private dressed = 0
  errors: Residuals = {}
  private frame = 0
  constructor(readonly skin: ActorSkin) {}
  private prepare(source: PerformanceTake, heat: Joint | null) {
    const { revision } = this.skin
    if (source === this.last && heat === this.heat && revision === this.dressed)
      return
    this.last = source
    this.heat = heat
    this.dressed = revision
    if (!this.skin.configure(source, heat)) return
    for (const s of sides) {
      const name = half(s)
      this.frames[s] = axes(
        this.skin.base.get(name + 'ForeArm')!,
        this.skin.base.get(name + 'Hand')!,
      )
      const foot = name + 'Foot'
      const center = this.skin.point(foot)
      const corners: Vector3[] = []
      for (const dx of [-0.027, 0.027])
        for (const z of [0.008, 0.19]) {
          corners.push(
            new Vector3(
              (s === 'L' ? 1 : -1) * 0.18 + dx,
              (-0.004 * source.look.height) / 100,
              z,
            ).sub(center),
          )
        }
      this.ground.set(foot, corners)
    }
  }
  private rotate(name: string, x: number, y: number, z: number) {
    this.skin
      .get(name)
      .quaternion.setFromEuler(new Euler(x * rad, y * rad, z * rad, 'YXZ'))
  }
  private limb(p: Pose, s: Side, hand = true) {
    const name = half(s),
      dir = s === 'L' ? 1 : -1
    const { upper, fore } = this.frames[s]
    this.rotate(name + 'Shoulder', 0, 0, dir * p[`clavicle${s}`])
    this.skin
      .get(name + 'Arm')
      .quaternion.copy(rotation(X, -p[`lift${s}`]))
      .multiply(rotation(Z, dir * p[`open${s}`]))
      .multiply(rotation(Y, dir * p[`swivel${s}`]))
      .multiply(inverseOf(upper))
    this.skin
      .get(name + 'ForeArm')
      .quaternion.copy(upper)
      .multiply(rotation(X, -p[`bend${s}`]))
      .multiply(rotation(Y, dir * p[`roll${s}`]))
      .multiply(inverseOf(fore))
    if (!hand) return
    const wrist = handle(s)
    const apply = (bone: string, axis: Vector3, amount: number) => {
      this.skin
        .get(bone)
        .quaternion.copy(fore)
        .multiply(rotation(axis, amount))
        .multiply(inverseOf(fore))
    }
    apply(wrist, Z, -dir * p[`wrist${s}`])
    const grip = p[`grip${s}`]
    for (const digit of ['Index', 'Middle', 'Ring', 'Pinky']) {
      const curl =
        grip * (digit === 'Index' ? 0.87 : digit === 'Pinky' ? 1.04 : 1)
      apply(wrist + digit + '1', Z, -dir * (curl * 0.66 - 12))
      apply(wrist + digit + '2', Z, -dir * curl * 0.84)
      apply(wrist + digit + '3', Z, -dir * curl * 0.43)
    }
    apply(wrist + 'Thumb1', X, grip * 0.37)
    apply(wrist + 'Thumb2', X, grip * 0.31)
    apply(wrist + 'Thumb3', Z, -dir * grip * 0.24)
  }
  pose(
    take: PerformanceTake,
    frame: number,
    heat: Joint | null = null,
    rest = false,
  ) {
    this.prepare(take, heat)
    this.frame = frame
    this.errors = {}
    const p = evaluate(take, frame)
    const { skin } = this
    skin.reset()
    if (!rest) {
      const root = skin.get('Hips')
      root.position.add(new Vector3(p.shift / 100, 0, p.depth / 100))
      this.rotate('Hips', 0, p.turn, 0)
      for (const [name, k] of [
        ['Spine', 0.24],
        ['Spine1', 0.38],
        ['Spine2', 0.38],
      ] as const) {
        this.rotate(name, p.bow * k, p.twist * k, -p.lean * k)
      }
      this.rotate('Neck', p.nod * 0.27, p.look * 0.31, p.tilt * 0.28)
      this.rotate('Head', p.nod * 0.73, p.look * 0.69, p.tilt * 0.72)
      this.rotate('Pony', -p.nod * 0.34, p.pony * 0.68, -p.tilt * 0.59)
      this.rotate('PonyEnd', p.pony * 0.37, p.pony * 0.43, p.pony * 0.15)
      this.rotate('Scarf', p.silk * 0.31, p.silk * 0.78, 0)
      this.rotate('ScarfEnd', p.silk * 0.62, p.silk * 0.29, p.silk * 0.32)
      for (const s of sides) {
        this.limb(p, s)
        const name = half(s)
        const stride = p[`stride${s}`],
          knee = p[`knee${s}`]
        const spread = (s === 'L' ? 1 : -1) * (p[`stance${s}`] - 4)
        this.rotate(name + 'UpLeg', -stride, 0, spread)
        this.rotate(name + 'Leg', knee - 4, 0, 0)
        this.rotate(
          name + 'Foot',
          stride - knee + 4 + p[`heel${s}`],
          0,
          -spread,
        )
      }
      let floor = Infinity
      for (const [key, points] of this.ground) {
        const bone = skin.get(key)
        bone.updateWorldMatrix(true, false)
        for (const v of points)
          floor = Math.min(floor, v.clone().applyMatrix4(bone.matrixWorld).y)
      }
      root.position.y += p.rise / 100 - floor
      if (take.contacts) this.errors = supportPose(skin, take, p, frame)
    }
    skin.root.updateMatrixWorld(true)
    skin.skeleton.update()
    return p
  }
  // Damped least squares. Evaluate only one arm, in world space. Pinned axes stay out of the Jacobian.
  reach(
    take: PerformanceTake,
    frame: number,
    s: Side,
    goal: Vector3,
  ): Partial<Pose> {
    const p = this.pose(take, frame, this.heat)
    const allowed: Channel[] = [
      `lift${s}`,
      `open${s}`,
      `bend${s}`,
      `swivel${s}`,
    ]
    const movable = allowed.filter((k) => !take.pins.includes(k))
    if (!movable.length) return {}
    const wrist = () => {
      this.limb(p, s, false)
      return this.skin.point(handle(s))
    }
    const out: Partial<Pose> = {}
    let best = Infinity
    for (let i = 0; i <= 14; i++) {
      const start = wrist()
      const delta = goal.clone().sub(start)
      const miss = delta.length()
      if (miss < best) {
        best = miss
        for (const key of movable) out[key] = Math.round(p[key])
      }
      if (miss < 0.002) break
      const columns = movable.map((k) => {
        p[k] += 0.35
        const col = wrist()
          .sub(start)
          .multiplyScalar(1 / 0.35)
        p[k] -= 0.35
        return col
      })
      const m = new Matrix3().multiplyScalar(0.000002)
      for (const col of columns) {
        const a = col.toArray()
        for (let r = 0; r < 3; r++)
          for (let c = 0; c < 3; c++) m.elements[r * 3 + c] += a[r] * a[c]
      }
      delta.applyMatrix3(m.invert())
      movable.forEach((key, j) => {
        const [lo, hi] = controls[key]
        p[key] = bound(p[key] + bound(columns[j].dot(delta), -14, 14), lo, hi)
      })
    }
    this.pose(take, frame, this.heat)
    return out
  }
  orbitPoint(take: PerformanceTake, p: Pose) {
    if (take.contacts?.grasp)
      return heldProp(
        this.skin,
        take.contacts,
        take.contacts.grasp,
        p,
        this.frame,
      )
    const x = p.orbX / 100,
      z = p.orbZ / 100
    if (take.prop === 'free' || take.prop === 'off')
      return new Vector3(0.43 + x, 1.39 + p.float / 100, 0.19 + z)
    const bone = take.prop === 'left' ? 'LeftHand' : 'RightHand'
    return this.skin
      .point(bone + 'Index1')
      .lerp(this.skin.point(bone + 'Pinky1'), 0.42)
      .add(new Vector3(x, 0.146 + p.float / 100, z))
  }
}
