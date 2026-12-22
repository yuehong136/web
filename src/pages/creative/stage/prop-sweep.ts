// Keep the standalone worker math-only, with no renderer or material globals.
import { Triangle } from 'three/src/math/Triangle.js'
import { Vector3 } from 'three/src/math/Vector3.js'

export type Surface = {
  triangles: Uint32Array
  rest: Float32Array
  bones: Uint16Array
  weights: Float32Array
}
export type SweepInput = {
  parts: Surface[]
  radius: number
  side: 1 | -1
  samples: { matrices: Float32Array; anchor: number[] }[]
}
export interface Clearance {
  risk: number[]
  side: number[]
  front: number[]
}

// ActorSkin binds directly in stage space. The palette contains each world matrix
// multiplied by the inverse bind. Keep joint positions and renderer buffers read-only.
function deform(
  part: Surface,
  palette: Float32Array,
  origin: number[],
  xyz: Float32Array,
) {
  const { rest, weights, bones } = part
  for (let p = 0, slot = 0; p < rest.length; p += 3, slot += 4) {
    const x = rest[p],
      y = rest[p + 1],
      z = rest[p + 2]
    let dx = -origin[0],
      dy = -origin[1],
      dz = -origin[2]
    for (let k = slot; k < slot + 4; k++) {
      const w = weights[k]
      if (!w) continue
      const i = bones[k] * 16
      dx +=
        w *
        (x * palette[i] +
          y * palette[i + 4] +
          z * palette[i + 8] +
          palette[i + 12])
      dy +=
        w *
        (x * palette[i + 1] +
          y * palette[i + 5] +
          z * palette[i + 9] +
          palette[i + 13])
      dz +=
        w *
        (x * palette[i + 2] +
          y * palette[i + 6] +
          z * palette[i + 10] +
          palette[i + 14])
    }
    xyz[p] = dx
    xyz[p + 1] = dy
    xyz[p + 2] = dz
  }
}

// The sphere includes the pins at the ends of the orbit. A near miss here
// warrants review. Only Blender reports intersections of actual triangles.
export function sweep(input: SweepInput): Clearance {
  const { parts, samples, side, radius } = input
  const shell = radius + 0.003
  const squared = shell * shell
  const output: Clearance = { risk: [], side: [], front: [] }
  const shape = new Triangle(),
    origin = new Vector3(),
    near = new Vector3()
  const xyz = new Float32Array(Math.max(...parts.map((p) => p.rest.length)))
  for (const [frame, pose] of samples.entries()) {
    let horizontal = 0,
      forward = 0,
      risk = false
    for (const part of parts) {
      deform(part, pose.matrices, pose.anchor, xyz)
      const { triangles } = part
      for (let i = 0; i < triangles.length; i += 3) {
        const a = triangles[i] * 3,
          b = triangles[i + 1] * 3,
          c = triangles[i + 2] * 3
        // Signed coordinates are relative to the prop centre. Broad phase
        // uses all three vertices so it also catches long spanning faces.
        const y0 = Math.min(xyz[a + 1], xyz[b + 1], xyz[c + 1])
        if (y0 > shell) continue
        const y1 = Math.max(xyz[a + 1], xyz[b + 1], xyz[c + 1])
        if (y1 < -shell) continue
        const x0 = Math.min(xyz[a], xyz[b], xyz[c])
        const x1 = Math.max(xyz[a], xyz[b], xyz[c])
        const z0 = Math.min(xyz[a + 2], xyz[b + 2], xyz[c + 2])
        const z1 = Math.max(xyz[a + 2], xyz[b + 2], xyz[c + 2])
        const dx = Math.max(0, x0, -x1)
        const dy = Math.max(0, y0, -y1)
        const dz = Math.max(0, z0, -z1)
        const rr = squared - dy * dy
        // To clear an entire triangle, clear its bounding box along one
        // axis. Its projection onto the two fixed axes limits the offset.
        if (dz * dz < rr)
          horizontal = Math.max(
            horizontal,
            (side === 1 ? x1 : -x0) + Math.sqrt(rr - dz * dz),
          )
        if (dx * dx < rr)
          forward = Math.max(forward, z1 + Math.sqrt(rr - dx * dx))
        if (risk || dx * dx + dz * dz > rr) continue
        shape.a.fromArray(xyz, a)
        shape.b.fromArray(xyz, b)
        shape.c.fromArray(xyz, c)
        shape.closestPointToPoint(origin, near)
        risk = near.lengthSq() <= squared
      }
    }
    if (risk) output.risk.push(frame)
    output.side.push(horizontal)
    output.front.push(forward)
  }
  return output
}
