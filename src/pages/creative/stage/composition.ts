import {
  Frustum,
  Matrix4,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Vector3,
  type Group,
} from 'three'
import type { PerformanceTake } from '@/api/creative-performance'
import type { Pose } from '@/pages/creative/stage/curves'
import type { Kinematics } from '@/pages/creative/stage/kinematics'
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

// An object is fully outside only when one plane excludes all of its
// samples. Disjoint silhouettes near a corner can remain a crop warning.
// Keep the fast path for a completely safe or a fully rejected sphere.
function checkStar(star: Group) {
  const points: Vector3[] = []
  let radius = 0
  for (const mesh of star.children) {
    if (!(mesh instanceof Mesh) || !mesh.visible) continue
    const pos = mesh.geometry.getAttribute('position')
    mesh.updateMatrix()
    for (let i = 0; i < pos.count; i++) {
      const point = new Vector3()
        .fromBufferAttribute(pos, i)
        .applyMatrix4(mesh.matrix)
      radius = Math.max(radius, point.length())
      points.push(point)
    }
  }
  if (!points.length) throw new Error('missing_prop')
  const local = new Frustum()
  const vp = new Matrix4()
  const pose = new Object3D()
  return (frame: Matrix4, center: Vector3, p: Pose) => {
    placeStar(pose, center, p)
    pose.updateMatrix()
    local.setFromProjectionMatrix(vp.multiplyMatrices(frame, pose.matrix))
    let clipped = false
    for (const plane of local.planes) {
      if (plane.constant >= radius) continue
      if (plane.constant < -radius) return 'outside'
      let inside = false
      for (const point of points) {
        if (plane.distanceToPoint(point) < 0) clipped = true
        else inside = true
        if (inside && clipped) break
      }
      if (!inside) return 'outside'
    }
    return clipped ? 'crop' : null
  }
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
    frustum = new Frustum()
  const p = new Vector3()
  const findings: FramingRisk[] = []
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
  const testProp = take.prop === 'off' ? null : checkStar(star)
  let f = 0
  return {
    advance(steps: number) {
      const stop = Math.min(take.frames, f + steps)
      for (; f < stop; f++) {
        const pose = rig.pose(take, f)
        frameCamera(camera, pose, aspect)
        frustum.setFromProjectionMatrix(
          vp.multiplyMatrices(
            camera.projectionMatrix,
            camera.matrixWorldInverse,
          ),
        )
        if (samples.some((read) => !frustum.containsPoint(read(p)))) {
          const outside = frustum.planes.some((plane) =>
            samples.every((read) => plane.distanceToPoint(read(p)) < 0),
          )
          record('head', f, outside)
        }
        if (testProp) {
          const crop = testProp(vp, rig.orbitPoint(take, pose), pose)
          if (crop) record('prop', f, crop === 'outside')
        }
      }
      return f === take.frames ? findings : null
    },
  }
}
