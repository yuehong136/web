import { Frustum, Matrix4, PerspectiveCamera, Vector3 } from 'three'
import type { PerformanceTake } from '@/api/creative-performance'
import type { Kinematics } from '@/pages/creative/stage/kinematics'
import { frameCamera } from '@/pages/creative/stage/scenery'

type Focus = 'head' | 'prop'
export interface FramingRisk {
  target: Focus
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

// Every interval uses the same zero-based, end-exclusive clock as local retakes.
// This is advisory framing evidence. No pixel occlusion or artistic intent is inferred.
export function framing(
  rig: Kinematics,
  take: PerformanceTake,
  aspect: number,
) {
  const camera = new PerspectiveCamera(42, aspect, 0.012, 120)
  const vp = new Matrix4(),
    frustum = new Frustum()
  const p = new Vector3()
  const findings: FramingRisk[] = []
  const open: Partial<Record<Focus, FramingRisk>> = {}
  const record = (target: Focus, frame: number) => {
    const prev = open[target]
    if (prev?.end === frame) {
      prev.end++
      return
    }
    const next = { target, start: frame, end: frame + 1 }
    findings.push(next)
    open[target] = next
  }
  rig.pose(take, 0)
  const samples = silhouette(rig)
  if (!samples.length) throw new Error('invalid_rig')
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
        if (samples.some((read) => !frustum.containsPoint(read(p))))
          record('head', f)
        if (take.prop !== 'off') {
          const center = rig.orbitPoint(take, pose)
          // 87 mm pivot offset and a 9.5 mm end cap. Project the swept sphere.
          if (
            frustum.planes.some(
              (plane) => plane.distanceToPoint(center) < 0.097,
            )
          )
            record('prop', f)
        }
      }
      return f === take.frames ? findings : null
    },
  }
}
