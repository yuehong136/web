import type { PerformanceTake } from '@/api/creative-performance'
import type { Kinematics } from '@/pages/creative/stage/kinematics'
import type { SweepInput, Surface } from '@/pages/creative/stage/prop-sweep'
import { Matrix4, type Vector3 } from 'three'

// Snapshot once per take while the framing scan already has each pose
// evaluated. Do not send project metadata, files, or GPU resources to the worker.
export function captureProp(
  rig: Kinematics,
  take: PerformanceTake,
  points: Vector3[],
): SweepInput | undefined {
  const { skin } = rig
  const identity = new Matrix4()
  const parts: Surface[] = []
  let vertices = 0,
    indices = 0
  if (
    take.frames > 144 ||
    skin.layers.length > 128 ||
    skin.skeleton.bones.length > 256
  )
    return
  for (const { mesh } of skin.layers) {
    if (!mesh.visible) continue
    const g = mesh.geometry,
      ix = g.index
    const pos = g.getAttribute('position'),
      joint = g.getAttribute('skinIndex'),
      weight = g.getAttribute('skinWeight')
    vertices += pos.count
    indices += ix?.count ?? 0
    if (
      vertices > 150000 ||
      indices > 900000 ||
      !ix ||
      ix.count % 3 !== 0 ||
      mesh.bindMode !== 'attached' ||
      !mesh.bindMatrix.equals(identity) ||
      joint.normalized ||
      weight.normalized ||
      pos.array.length !== pos.count * 3 ||
      joint.array.length !== pos.count * 4 ||
      weight.array.length !== pos.count * 4
    )
      return
    parts.push({
      triangles: new Uint32Array(ix.array),
      rest: new Float32Array(pos.array),
      bones: new Uint16Array(joint.array),
      weights: new Float32Array(weight.array),
    })
  }
  if (!parts.length || !skin.skeleton.boneMatrices) return
  return {
    parts,
    radius: points.reduce((d, p) => Math.max(d, p.length()), 0),
    side: take.prop === 'right' ? -1 : 1,
    samples: [],
  }
}

export function capturePose(
  probe: SweepInput | undefined,
  rig: Kinematics,
  star: Vector3,
) {
  if (!probe) return
  const skeleton = rig.skin.skeleton
  const matrices = skeleton.boneMatrices!.slice(0, skeleton.bones.length * 16)
  probe.samples.push({ matrices, anchor: star.toArray() })
}
