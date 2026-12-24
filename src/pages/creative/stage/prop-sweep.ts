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

// Triangles that follow each other in the index sit close together on the body,
// so a batch of them can be skipped as a whole.
const BATCH = 128 * 3
// Covers rounding and weights that add up to almost one, in metres.
const SLACK = 0.001

type Batch = {
  start: number
  end: number
  vertices: Uint32Array
  // For each bone: its palette offset, then the centre and half size of a box
  // around the rest vertices it moves. Null when the batch cannot be bounded.
  boxes: Float64Array | null
}

function batches({ triangles, rest, bones, weights }: Surface): Batch[] {
  const output: Batch[] = []
  const owner = new Uint32Array(rest.length / 3)
  for (let start = 0; start < triangles.length; start += BATCH) {
    const end = Math.min(triangles.length, start + BATCH)
    const id = output.length + 1
    const vertices: number[] = []
    const spans = new Map<number, number[]>()
    let bounded = true
    for (let i = start; i < end; i++) {
      const v = triangles[i]
      if (owner[v] === id) continue
      owner[v] = id
      vertices.push(v)
      let total = 0
      for (let k = v * 4; k < v * 4 + 4; k++) {
        const w = weights[k]
        if (!w) continue
        if (w < 0) bounded = false
        total += w
        let span = spans.get(bones[k])
        if (!span) {
          span = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
          spans.set(bones[k], span)
        }
        for (let axis = 0; axis < 3; axis++) {
          const at = rest[v * 3 + axis]
          if (at < span[axis]) span[axis] = at
          if (at > span[axis + 3]) span[axis + 3] = at
        }
      }
      if (Math.abs(total - 1) > 0.0001) bounded = false
    }
    const boxes = [...spans].flatMap(([bone, [x0, y0, z0, x1, y1, z1]]) => [
      bone * 16,
      (x0 + x1) / 2,
      (y0 + y1) / 2,
      (z0 + z1) / 2,
      (x1 - x0) / 2,
      (y1 - y0) / 2,
      (z1 - z0) / 2,
    ])
    output.push({
      start,
      end,
      vertices: Uint32Array.from(vertices),
      boxes: bounded ? Float64Array.from(boxes) : null,
    })
  }
  return output
}

// A skinned vertex is a weighted mean of the places its bones would carry it
// to, so it stays inside the range of its bones' transformed boxes. Writes
// that range relative to the prop centre: three minima, then three maxima.
function enclose(
  boxes: Float64Array,
  palette: Float32Array,
  origin: number[],
  range: Float64Array,
) {
  for (let axis = 0; axis < 3; axis++) {
    let low = Infinity,
      high = -Infinity
    for (let n = 0; n < boxes.length; n += 7) {
      const i = boxes[n] + axis
      const x = palette[i],
        y = palette[i + 4],
        z = palette[i + 8]
      const centre =
        boxes[n + 1] * x +
        boxes[n + 2] * y +
        boxes[n + 3] * z +
        palette[i + 12] -
        origin[axis]
      const half =
        boxes[n + 4] * Math.abs(x) +
        boxes[n + 5] * Math.abs(y) +
        boxes[n + 6] * Math.abs(z)
      if (centre - half < low) low = centre - half
      if (centre + half > high) high = centre + half
    }
    range[axis] = low
    range[axis + 3] = high
  }
}

// ActorSkin binds directly in stage space. The palette contains each world matrix
// multiplied by the inverse bind. Keep joint positions and renderer buffers read-only.
function deform(
  part: Surface,
  vertices: Uint32Array,
  palette: Float32Array,
  origin: number[],
  xyz: Float32Array,
) {
  const { rest, weights, bones } = part
  for (let n = 0; n < vertices.length; n++) {
    const p = vertices[n] * 3,
      slot = vertices[n] * 4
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
  const work = parts.flatMap((part) =>
    batches(part).map((batch) => ({ part, batch })),
  )
  const range = new Float64Array(6)
  const limit = shell + SLACK
  for (const [frame, pose] of samples.entries()) {
    let horizontal = 0,
      forward = 0,
      risk = false
    for (const { part, batch } of work) {
      if (batch.boxes) {
        enclose(batch.boxes, pose.matrices, pose.anchor, range)
        const [x0, y0, z0, x1, y1, z1] = range
        if (y0 > limit || y1 < -limit) continue
        // Skip a batch that can neither raise an offset nor touch the shell.
        const besideX = x0 > limit || x1 < -limit
        const besideZ = z0 > limit || z1 < -limit
        if (
          (besideZ || (side === 1 ? x1 : -x0) + limit <= horizontal) &&
          (besideX || z1 + limit <= forward) &&
          (risk || besideX || besideZ)
        )
          continue
      }
      deform(part, batch.vertices, pose.matrices, pose.anchor, xyz)
      const { triangles } = part
      for (let i = batch.start; i < batch.end; i += 3) {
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
