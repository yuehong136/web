import { AnimationMixer, LoopOnce, Vector3 } from 'three'
import { BVHLoader } from 'three/addons/loaders/BVHLoader.js'
import type { SkeletonSample } from '@/api/creative-stage'

export const maxBvhBytes = 3 * 1024 * 1024
// Same order as the server's joints/1. BVH and scene node names stay on the client.
const roles = [
  ['hips', 'pelvis', 'root', 'hip'],
  ['neck', 'neck1', 'neck01', 'chest'],
  ['head', 'head1'],
  ...['left', 'right'].flatMap((side) => {
    const s = side.charAt(0)
    const names = (...keys: string[]) =>
      keys.flatMap((k) => [side + k, s + k, k + s])
    return [
      names('arm', 'upperarm', 'uparm', 'humerus'),
      names('forearm', 'lowerarm', 'elbow', 'radius'),
      names('hand', 'wrist'),
      names('upleg', 'thigh', 'upperleg', 'hip', 'femur'),
      names('leg', 'shin', 'lowerleg', 'knee', 'tibia', 'calf'),
      names('foot', 'ankle'),
      names('toebase', 'toe', 'toe0', 'toes', 'ball'),
    ]
  }),
]
const canon = (name: string) =>
  name
    .split(':')
    .at(-1)!
    .toLowerCase()
    .replace(/^(mixamorig|bip0?1|armature|def)/, '')
    .replace(/[^a-z0-9]/g, '')
const reject = (): never => {
  throw new Error('bvh_invalid')
}
const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d{1,3})?$/
function numeric(token: string) {
  if (token.length > 24 || !number.test(token) || Math.abs(Number(token)) > 1e6)
    reject()
}

// BVHLoader is intentionally permissive. Bound work and replace object paths before invoking it.
function checked(text: string) {
  if (!text || text.length > maxBvhBytes || text.includes('\u0000')) reject()
  const lines = text.trim().split(/[\r\n]+/)
  if (lines.length > 3600) reject()
  const source = lines.map((l) => l.trim()).filter(Boolean)
  const names: string[] = [],
    out: string[] = []
  let i = 0,
    channels = 0
  function read() {
    const line = source[i++]
    return !line || line.length > 32000 ? reject() : line
  }
  function requireLine(s: string) {
    if (read() !== s) reject()
    out.push(s)
  }
  function bone(depth: number) {
    if (depth > 40 || names.length > 191) reject()
    const declaration = read()
    const end = declaration === 'End Site'
    if (end && depth > 0) out.push(declaration)
    else {
      const match = /^(ROOT|JOINT)\s+([^\s{}]{1,96})$/u.exec(declaration)
      if (!match || match[1] !== (!depth ? 'ROOT' : 'JOINT')) return reject()
      names.push(match[2])
      out.push(match[1] + ' Bone' + names.length)
    }
    requireLine('{')
    const offset = read().split(/\s+/)
    if (offset.length !== 4 || offset[0] !== 'OFFSET') reject()
    offset.slice(1).forEach(numeric)
    out.push(offset.join(' '))
    if (!end) {
      const [head, size, ...axes] = read().split(/\s+/)
      if (
        head !== 'CHANNELS' ||
        String(axes.length) !== size ||
        ![3, 6].includes(axes.length) ||
        (!depth && axes.length !== 6) ||
        new Set(axes).size !== axes.length ||
        axes.some((v) => !/^[XYZ](rotation|position)$/.test(v)) ||
        axes.filter((v) => v.endsWith('rotation')).length !== 3
      )
        reject()
      channels += axes.length
      out.push(['CHANNELS', size, ...axes].join(' '))
      while (source[i] !== '}') bone(depth + 1)
    }
    requireLine('}')
  }
  requireLine('HIERARCHY')
  bone(0)
  requireLine('MOTION')
  const count = /^Frames:\s*(\d+)$/.exec(read())
  const dt = /^Frame\s+Time:\s*(\S+)$/.exec(read())
  if (!count || !dt) return reject()
  numeric(dt[1])
  const frames = Number(count[1]),
    step = Number(dt[1])
  if (
    frames < 2 ||
    frames > 900 ||
    step < 1 / 300 ||
    step > 1 ||
    frames * step > 30.1 ||
    frames !== source.length - i ||
    frames * channels > 320000
  )
    reject()
  out.push('Frames: ' + frames, 'Frame Time: ' + step)
  for (; i < source.length;) {
    const samples = read().split(/\s+/)
    if (samples.length !== channels) reject()
    samples.forEach(numeric)
    out.push(samples.join(' '))
  }
  return { names, step, frames, normalized: out.join('\n') }
}

export function openMotion(text: string) {
  const { names, frames, step, normalized } = checked(text)
  const mapped = names.map(canon)
  const soma =
    mapped.includes('leftshin') &&
    !mapped.includes('leftupleg') &&
    !mapped.includes('leftthigh')
  const mapping = roles.map((aliases, i) => {
    const special =
      soma && [6, 7, 13, 14].includes(i)
        ? [(i < 10 ? 'left' : 'right') + ([6, 13].includes(i) ? 'leg' : 'shin')]
        : []
    return (
      [...special, ...aliases]
        .map((v) => mapped.indexOf(v))
        .find((n) => n >= 0) ?? -1
    )
  })
  return { names, mapping, frames, step, normalized }
}
export type BvhSource = ReturnType<typeof openMotion>

export function measureMotion(
  file: BvhSource,
  assignment: number[],
  up: 'Y' | 'Z',
  start = 0,
  end = file.frames - 1,
): SkeletonSample {
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end >= file.frames ||
    start >= end ||
    assignment.length !== roles.length ||
    assignment.some((i) => !file.names[i]) ||
    new Set(assignment).size !== roles.length
  )
    reject()
  const { clip, skeleton } = new BVHLoader().parse(file.normalized)
  const root = skeleton.bones[0]
  const joints = assignment.map(
    (i) => skeleton.getBoneByName('Bone' + (i + 1)) ?? reject(),
  )
  const mixer = new AnimationMixer(root)
  const action = mixer.clipAction(clip)
  action.setLoop(LoopOnce, 1)
  action.clampWhenFinished = true
  action.play()
  const samples: number[][] = []
  const n = Math.min(180, end - start + 1)
  let scale = 1,
    angle = 0
  const horizontal = new Vector3(),
    axis = new Vector3(0, 1, 0)
  try {
    for (let i = 0; i < n; i++) {
      // Use the original key times. Normalizing only after this seek keeps the
      // selected start pose as origin, including a partial stride after a turn.
      const tick = start + ((end - start) * i) / (n - 1)
      mixer.setTime((clip.duration * tick) / (file.frames - 1))
      root.updateWorldMatrix(true, true)
      const body = joints.map((b) => {
        const v = new Vector3().setFromMatrixPosition(b.matrixWorld)
        return up === 'Z' ? new Vector3(v.x, v.z, -v.y) : v
      })
      if (!i) {
        const hip = body[6].clone().sub(body[13])
        angle = Math.atan2(hip.z, hip.x)
        horizontal.set(body[0].x, Math.min(body[8].y, body[15].y), body[0].z)
        const len = body[6].distanceTo(body[7]) + body[7].distanceTo(body[8])
        if (!Number.isFinite(len) || len < 0.001 || len > 10000) reject()
        scale = 840 / len
      }
      const row = body.flatMap((v) =>
        v
          .sub(horizontal)
          .applyAxisAngle(axis, angle)
          .multiplyScalar(scale)
          .toArray()
          .map(Math.round),
      )
      if (row.some((v) => !Number.isInteger(v) || Math.abs(v) > 12000)) reject()
      samples.push(row)
    }
    return { version: 'joints/1', samples }
  } finally {
    mixer.stopAllAction()
    mixer.uncacheRoot(root)
    skeleton.dispose()
  }
}
