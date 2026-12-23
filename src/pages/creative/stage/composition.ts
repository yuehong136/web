import {
  Matrix4,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Vector3,
  Vector4,
  type Group,
} from 'three'
import type { PerformanceTake } from '@/api/creative-performance'
import type { Kinematics } from '@/pages/creative/stage/kinematics'
import { capturePose, captureProp } from '@/pages/creative/stage/prop-probes'
import type { SweepInput } from '@/pages/creative/stage/prop-sweep'
import {
  captureAnchors,
  type AnchorsAt,
} from '@/pages/creative/stage/contact-authoring'
import { frameCamera, placeStar } from '@/pages/creative/stage/scenery'

type Focus = 'head' | 'prop'
export interface FramingRisk {
  target: Focus
  outside: boolean
  start: number
  end: number
}

// Select silhouette samples in the actual fitted rest shape. A point on the
// head bone alone misses the hairline when the camera moves in.
function silhouette(rig: Kinematics) {
  const { skin } = rig
  const head = skin.skeleton.bones.indexOf(skin.get('Head'))
  const probes: Array<{
    direction: Vector3
    best: number
    sample?: (point: Vector3) => Vector3
  }> = []
  for (const x of [-1, 0, 1])
    for (const y of [-1, 0, 1])
      for (const z of [-1, 0, 1])
        if (x || y || z)
          probes.push({ direction: new Vector3(x, y, z), best: -Infinity })
  const pos = new Vector3()
  for (const { mesh } of skin.layers) {
    if (!mesh.visible) continue
    const g = mesh.geometry,
      weights = g.getAttribute('skinWeight'),
      bones = g.getAttribute('skinIndex'),
      v = g.getAttribute('position')
    for (let i = 0; i < v.count; i++) {
      let yes = false
      for (let k = 0; k < 4; k++) {
        if (
          bones.getComponent(i, k) === head &&
          weights.getComponent(i, k) >= 0.45
        ) {
          yes = true
          break
        }
      }
      if (!yes) continue
      pos.fromBufferAttribute(v, i)
      const sample = (p: Vector3) =>
        mesh
          .applyBoneTransform(i, p.fromBufferAttribute(v, i))
          .applyMatrix4(mesh.matrixWorld)
      for (const q of probes) {
        const dot = q.direction.dot(pos)
        if (dot > q.best) {
          q.best = dot
          q.sample = sample
        }
      }
    }
  }
  return [...new Set(probes.flatMap((q) => (q.sample ? [q.sample] : [])))]
}

// Use homogeneous clip coordinates. Moving the camera backwards along
// its own axis adds metres to w without changing x or y. A 95% gate
// leaves 2.5% clearance on each side, at any aspect and focal length.
function cameraGate() {
  const clip = new Vector4()
  let extra = -Infinity,
    clipped = false,
    shared = 63
  return {
    reset() {
      clipped = false
      shared = 63
      extra = -Infinity
    },
    probe(point: Vector3, transform: Matrix4) {
      const { x, y, z, w } = clip
        .set(point.x, point.y, point.z, 1)
        .applyMatrix4(transform)
      const outside =
        (x < -w ? 1 : 0) |
        (x > w ? 2 : 0) |
        (y < -w ? 4 : 0) |
        (y > w ? 8 : 0) |
        (z < -w ? 16 : 0) |
        (z > w ? 32 : 0)
      if (outside) clipped = true
      // A full exit needs all points beyond one common plane. Leave
      // corner cases as crop warnings when visibility is ambiguous.
      shared &= outside
      extra = Math.max(
        extra,
        Math.max(Math.abs(x), Math.abs(y)) / 0.95 - w,
        0.012 - w,
      )
    },
    result() {
      return { clipped, outside: shared !== 0, extra }
    },
  }
}

function propVertices(star: Group) {
  const points: Vector3[] = []
  for (const mesh of star.children) {
    if (!(mesh instanceof Mesh) || !mesh.visible) continue
    const pos = mesh.geometry.getAttribute('position')
    mesh.updateMatrix()
    for (let i = 0; i < pos.count; i++)
      points.push(
        new Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix),
      )
  }
  if (!points.length) throw new Error('missing_prop')
  return points
}

export type AnchorScan = Partial<
  Record<'L' | 'R' | 'grasp', { mm: number; frame: number; samples: number }>
>
export type FrameScan = {
  anchors?: AnchorScan
  positions?: AnchorsAt[]
  take: PerformanceTake
  aspect: number
  asset?: string
  risks: FramingRisk[] | null
  minimum: number[]
  probe?: SweepInput
}

// Every interval uses the same zero-based, end-exclusive clock as local retakes.
// This is advisory framing evidence. No pixel occlusion or artistic intent is inferred.
export function framing(
  rig: Kinematics,
  take: PerformanceTake,
  aspect: number,
  star: Group,
) {
  const camera = new PerspectiveCamera(42, aspect, 0.012, 120)
  const vp = new Matrix4(),
    transform = new Matrix4()
  const gate = cameraGate(),
    prop = new Object3D()
  const minimum: number[] = []
  const p = new Vector3()
  const findings: FramingRisk[] = []
  const anchors: AnchorScan = {}
  const positions: AnchorsAt[] = []
  const open: Partial<Record<Focus, FramingRisk>> = {}
  const record = (target: Focus, frame: number, outside: boolean) => {
    const prev = open[target]
    if (prev?.end === frame && prev.outside === outside) {
      prev.end++
      return
    }
    const next = { target, outside, start: frame, end: frame + 1 }
    findings.push(next)
    open[target] = next
  }
  rig.pose(take, 0)
  const samples = silhouette(rig)
  if (!samples.length) throw new Error('invalid_rig')
  const vertices = take.prop === 'off' ? null : propVertices(star)
  const probe =
    vertices && take.frames <= 144
      ? captureProp(rig, take, vertices)
      : undefined
  let f = 0
  return {
    probe,
    minimum,
    anchors,
    positions,
    advance(steps: number) {
      const stop = Math.min(take.frames, f + steps)
      for (; f < stop; f++) {
        const pose = rig.pose(take, f)
        if (!take.contacts?.floor || !take.contacts.grasp)
          positions.push(captureAnchors(rig.skin, take.prop, pose.turn))
        if (take.contacts)
          for (const lane of ['L', 'R', 'grasp'] as const) {
            const mm = rig.errors[lane]
            if (mm === undefined) continue
            const a = (anchors[lane] ??= { mm, frame: f, samples: 0 })
            a.samples++
            if (mm > a.mm) {
              a.frame = f
              a.mm = mm
            }
          }
        frameCamera(camera, pose, aspect)
        vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        gate.reset()
        for (const read of samples) gate.probe(read(p), vp)
        const head = gate.result()
        if (head.clipped) record('head', f, head.outside)
        let extra = head.extra
        if (vertices) {
          gate.reset()
          placeStar(prop, rig.orbitPoint(take, pose), pose)
          capturePose(probe, rig, prop.position)
          prop.updateMatrix()
          transform.multiplyMatrices(vp, prop.matrix)
          for (const point of vertices) gate.probe(point, transform)
          const star = gate.result()
          if (star.clipped) record('prop', f, star.outside)
          extra = Math.max(extra, star.extra)
        }
        minimum.push(Math.max(45, Math.ceil(pose.distance + 100 * extra)))
      }
      return f === take.frames ? findings : null
    },
  }
}
