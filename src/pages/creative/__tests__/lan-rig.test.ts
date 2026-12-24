// @vitest-environment node
import { readFileSync } from 'node:fs'
import { expect, it, beforeAll, afterAll, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { sweep } from '@/pages/creative/stage/prop-sweep'
import { offsetTake, routes } from '@/pages/creative/stage/prop-offset'
import { framing } from '@/pages/creative/stage/composition'
import { frameCamera, Scenery } from '@/pages/creative/stage/scenery'
import { lanSequence } from '@/pages/creative/stage/lan-scene'
import { performanceSchema } from '@/api/creative-performance'
import { PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { ActorSkin, readActor } from '@/pages/creative/stage/skin'
import { Kinematics } from '@/pages/creative/stage/kinematics'
import { emptyTake, pin, setKeys } from '@/pages/creative/stage/curves'

it('checks the exercise rig by digest and never falls back from a failed private rig', async () => {
  const pid = '1'.repeat(32)
  const signal = new AbortController().signal
  const data = readFileSync('src/assets/creative/lan-1.glb')
  const api = vi
    .spyOn(apiClient, 'get')
    .mockResolvedValueOnce(new Blob([Uint8Array.from(data)]))
    .mockResolvedValueOnce(new Blob(['different']))
    .mockRejectedValueOnce(new Error('expired_grant'))
  try {
    const preview = await readActor(pid, 'lan/1', undefined, signal)
    expect(preview.bones.size).toBe(56)
    preview.destroy()
    const root = '/v1/creative/projects/' + pid
    expect(api).toHaveBeenNthCalledWith(
      1,
      root + '/samples/lan/1/model',
      expect.objectContaining({ signal }),
    )
    await expect(readActor(pid, 'lan/1')).rejects.toThrow(
      'performance_asset_changed',
    )
    const privateRig = { rig: 'lan/1', label: 'Custom', asset: '2'.repeat(64) }
    await expect(readActor(pid, 'lan/1', privateRig)).rejects.toThrow(
      'expired_grant',
    )
    expect(api.mock.calls[2]?.[0]).toBe(
      root + '/performance/rigs/' + privateRig.asset,
    )
    await expect(readActor(pid, 'other/1')).rejects.toThrow('invalid_rig')
    expect(api).toHaveBeenCalledTimes(3)
  } finally {
    api.mockRestore()
  }
})

let skin: ActorSkin
let rig: Kinematics
const set = new Scenery()
const original = emptyTake(72)
beforeAll(async () => {
  const data = readFileSync('src/assets/creative/lan-1.glb')
  const file = await new GLTFLoader().parseAsync(
    Uint8Array.from(data).buffer,
    '',
  )
  skin = new ActorSkin(file.scene)
  rig = new Kinematics(skin)
})
afterAll(() => {
  skin?.destroy()
  set.dispose()
})
it('loads the authored GLB, rebinds one elbow without drifting its children or changing rest skin', () => {
  rig.pose(original, 0, null, true)
  expect(skin.skeleton.bones[0].name).toBe('Hips')
  expect(skin.bones.size).toBe(56)
  const elbow = skin.point('LeftForeArm'),
    start = skin.point('LeftHand')
  const suit = skin.layers.find((l) => l.fabric.name === 'Suit')!
  const g = suit.mesh.geometry
  const rebind = {
    ...original,
    bind: { LeftForeArm: { x: 10, y: 0, z: 0, influence: 70 } },
  }
  rig.pose(rebind, 0, 'LeftForeArm', true)
  expect(skin.point('LeftHand').distanceTo(start)).toBeLessThan(1e-7)
  expect(skin.point('LeftForeArm').x - elbow.x).toBeCloseTo(0.01)
  let changed = 0,
    max = 0,
    drift = 0
  const weights = g.getAttribute('skinWeight')
  for (let i = 0; i < weights.count; i++) {
    let sum = 0
    for (let j = 0; j < 4; j++) {
      const w = weights.getComponent(i, j)
      sum += w
      if (Math.abs(w - suit.weights[4 * i + j]) > 1e-4) changed++
    }
    max = Math.max(max, Math.abs(sum - 1))
    const p = new Vector3().fromBufferAttribute(g.getAttribute('position'), i)
    drift = Math.max(
      drift,
      suit.mesh.applyBoneTransform(i, p.clone()).distanceTo(p),
    )
  }
  expect(changed).toBeGreaterThan(12)
  expect(max).toBeLessThan(1e-6)
  expect(drift).toBeLessThan(1e-6)
  expect(suit.mesh.material).not.toBe(suit.fabric)
  rig.pose(original, 0)
  expect(suit.mesh.material).toBe(suit.fabric)
  expect(g.getAttribute('skinWeight').array).toEqual(suit.weights)
  expect(skin.point('LeftHand').y).toBeLessThan(skin.point('LeftForeArm').y)
})
it('keeps IK attached to the wrist, respects pins and animates the prop and fingers', () => {
  const take = pin(
    setKeys(original, { openL: 34, liftL: 10, bendL: 55 }, 0),
    'openL',
  )
  rig.pose(take, 0)
  const target = skin.point('LeftHand').add(new Vector3(-0.04, 0.133, 0.03))
  const patch = rig.reach(take, 0, 'L', target)
  expect(patch.openL).toBeUndefined()
  const changed = setKeys(take, patch, 0)
  rig.pose(changed, 0)
  expect(skin.point('LeftHand').distanceTo(target)).toBeLessThan(0.03)
  const finger = skin.point('LeftHandIndex3')
  const closed = setKeys(changed, { gripL: 88, bendL: 120 }, 0)
  const p = rig.pose(closed, 0)
  expect(skin.point('LeftHandIndex3').distanceTo(finger)).toBeGreaterThan(0.05)
  expect(rig.orbitPoint(closed, p).y).toBeGreaterThan(
    skin.point('LeftHandMiddle1').y,
  )
})
it('reshapes from immutable rest coordinates and toggles complete costume parts', () => {
  rig.pose(original, 0, null, true)
  const hand = skin.point('RightHand')
  const styled = {
    ...original,
    look: {
      ...original.look,
      height: 108,
      shoulders: 114,
      hair: 85,
      scarf: false,
      armor: false,
    },
  }
  rig.pose(styled, 0, null, true)
  expect(skin.point('RightHand').x).toBeLessThan(hand.x)
  expect(skin.point('RightHand').y).toBeCloseTo(hand.y * 1.08)
  expect(skin.layers.filter((l) => !l.mesh.visible).length).toBeGreaterThan(3)
  rig.pose(original, 0, null, true)
  expect(skin.point('RightHand').distanceTo(hand)).toBeLessThan(1e-8)
  expect(skin.layers.every((l) => l.mesh.visible)).toBe(true)
})

it('keeps the face in view across 480 camera frames, with the armillary in the second and third shots', () => {
  const clips = lanSequence()
  expect(clips.reduce((n, c) => n + c.frames, 0)).toBe(480)
  const camera = new PerspectiveCamera()
  for (const [index, take] of clips.entries()) {
    expect(performanceSchema.safeParse(take).success).toBe(true)
    let face = 0,
      star = 0
    for (let f = 0; f < take.frames; f++) {
      const pose = rig.pose(take, f)
      frameCamera(camera, pose, 16 / 9)
      const actor = skin
        .point('Head')
        .add(new Vector3(0, 0.072, 0.045))
        .project(camera)
      const object = rig.orbitPoint(take, pose).project(camera)
      face = Math.max(face, Math.abs(actor.x), Math.abs(actor.y))
      star = Math.max(star, Math.abs(object.x), Math.abs(object.y))
    }
    expect(face, 'face, shot ' + (index + 1)).toBeLessThan(0.94)
    if (index === 1 || index === 2)
      expect(star, 'star, shot ' + (index + 1)).toBeLessThan(0.93)
  }
})

it('detects clipped hair and raised props, groups adjacent frames and never counts disabled props', () => {
  const shot = setKeys(
    lanSequence()[1],
    { distance: 246, target: 140, orbX: 0 },
    119,
  )
  const read = (t: typeof shot) =>
    framing(rig, t, 16 / 9, set.star).advance(t.frames)!
  const clipped = setKeys(shot, { target: 126, distance: 246 }, 119)
  const hour = setKeys(shot, { float: 12, liftL: 58, bendL: 82 }, 119)
  expect(read(clipped)).toContainEqual(
    expect.objectContaining({ target: 'head', end: 120 }),
  )
  expect(read(hour)).toContainEqual(
    expect.objectContaining({ target: 'prop', end: 120 }),
  )
  expect(read({ ...hour, prop: 'off' }).some((r) => r.target === 'prop')).toBe(
    false,
  )
  const safe = setKeys(
    shot,
    { distance: 258, target: 145, float: 1, liftL: 34 },
    119,
  )
  const work = framing(rig, safe, 16 / 9, set.star)
  expect(work.advance(12)).toBeNull()
  expect(work.advance(108)).toEqual([])
  const events = read(hour)
  expect(
    events.every(
      (r, i) =>
        r.end > r.start &&
        events
          .slice(i + 1)
          .every(
            (l) =>
              l.target !== r.target ||
              l.start > r.end ||
              (r.end === l.start && r.outside !== l.outside),
          ),
    ),
  ).toBe(true)
})
it('tracks the two star edge transitions in the calibrated 24 fps close-up', () => {
  // Checked on the tilted brass outer arc in Blender and on the exported GLB.
  // Keep the original tight shot as a clipping fixture.
  const shot = setKeys(
    setKeys(lanSequence()[3], { distance: 177 }, 0),
    { distance: 102, pan: 0 },
    93,
  )
  const before = set.star.matrixWorld.clone()
  const work = framing(rig, shot, 16 / 9, set.star)
  expect(work.advance(42)).toBeNull()
  expect(work.advance(21)).toBeNull()
  const report = work.advance(57)!
  expect(work.minimum).toHaveLength(120)
  expect(Math.max(...work.minimum)).toBe(197)
  const safe = {
    ...shot,
    tracks: {
      ...shot.tracks,
      distance: [{ frame: 0, value: 197, ease: 'hold' as const }],
    },
  }
  expect(framing(rig, safe, 16 / 9, set.star).advance(120)).toEqual([])
  expect(report.filter((row) => row.target === 'prop')).toEqual([
    { target: 'prop', outside: false, start: 41, end: 63 },
    { target: 'prop', outside: true, start: 63, end: 120 },
  ])
  expect(set.star.matrixWorld.equals(before)).toBe(true)
})
it('protects all four shots and can separate a prop from the old pose without changing the arm or camera', () => {
  const measure = (t: typeof original) => {
    const scan = framing(rig, t, 16 / 9, set.star)
    expect(scan.advance(144)).toEqual([])
    expect(scan.probe?.samples).toHaveLength(t.frames)
    return sweep(scan.probe!)
  }
  for (const t of lanSequence()) expect(measure(t).risk).toEqual([])
  const t = lanSequence()[1]
  const before = { ...t, tracks: { ...t.tracks } }
  delete before.tracks.orbX
  const report = measure(before)
  expect(report.risk).toHaveLength(120)
  const options = routes(before, report)
  expect(options.map((r) => r.lane)).toEqual(['orbX', 'orbZ'])
  for (const route of options) {
    const after = offsetTake(before, route)!
    expect(after.tracks.rollL).toBe(before.tracks.rollL)
    expect(after.tracks.distance).toBe(before.tracks.distance)
    expect(route.keys.length).toBeLessThan(8)
    expect(measure(after).risk).toEqual([])
    expect(offsetTake(after, route)).toBeUndefined()
    expect(offsetTake(pin(before, route.lane), route)).toBeUndefined()
    expect(offsetTake({ ...before, prop: 'off' }, route)).toBeUndefined()
  }
  expect(
    framing(rig, { ...before, prop: 'off' }, 16 / 9, set.star).probe,
  ).toBeUndefined()
  expect(before.tracks.orbX).toBeUndefined()
  const origin = rig.orbitPoint(before, rig.pose(before, 37))
  const next = setKeys(before, { orbX: -14, orbZ: 32 }, 37)
  const dx = rig.orbitPoint(next, rig.pose(next, 37)).sub(origin)
  expect(dx.distanceTo(new Vector3(-0.14, 0, 0.32))).toBeLessThan(0.000001)
})

it('skips distant parts of the rig without changing any result', () => {
  for (const [index, shot] of lanSequence().entries()) {
    const take = { ...shot, tracks: { ...shot.tracks } }
    if (index === 1) delete take.tracks.orbX
    const scan = framing(rig, take, 16 / 9, set.star)
    scan.advance(take.frames)
    const { parts, samples, radius } = scan.probe!
    const poses = samples.filter((_, frame) => frame % 20 === 0)
    // Doubled weights with halved matrices leave every vertex in place, but
    // weights that do not add up to one make the sweep read every triangle.
    const everything = {
      radius,
      parts: parts.map((part) => ({
        ...part,
        weights: part.weights.map((w) => w * 2),
      })),
      samples: poses.map((pose) => ({
        ...pose,
        matrices: pose.matrices.map((m) => m / 2),
      })),
    }
    for (const side of [1, -1] as const) {
      const report = sweep({ parts, radius, side, samples: poses })
      expect(report).toEqual(sweep({ ...everything, side }))
      expect(report.risk).toHaveLength(index === 1 ? poses.length : 0)
    }
  }
})

it('detects a face spanning the prop even if all vertices lie outside the rotation envelope', () => {
  const check = sweep({
    radius: 0.0965,
    side: -1,
    samples: [
      {
        anchor: [0, 0, 0],
        matrices: new Float32Array([
          1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
        ]),
      },
    ],
    parts: [
      {
        rest: new Float32Array([-0.23, -0.18, 0, 0.23, -0.18, 0, 0, 0.2, 0]),
        bones: new Uint16Array(12),
        weights: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
        triangles: new Uint32Array([0, 1, 2]),
      },
    ],
  })
  expect(check.risk).toEqual([0])
  const take = { ...emptyTake(1), prop: 'right' as const }
  const plans = routes(take, check)
  expect(plans[0].peak).toBeLessThan(-23)
  expect(plans[1].peak).toBeGreaterThan(9)
  expect(routes(take, { ...check, side: [0.46], front: [Infinity] })).toEqual(
    [],
  )
  expect(
    routes(
      {
        ...take,
        pickups: [{ start: 0, end: 1, tracks: { orbX: plans[0].keys } }],
      },
      check,
    ).map((x) => x.lane),
  ).toEqual(['orbZ'])
})

it('leaves a clear dolly path through the actual set to the face and feet', () => {
  const art = new Scenery()
  const camera = new PerspectiveCamera()
  const sight = new Raycaster()
  try {
    for (const [index, take] of lanSequence().entries()) {
      for (const frame of [0, 12, 36, 60, 84, 108, 119]) {
        const pose = rig.pose(take, frame)
        frameCamera(camera, pose, 16 / 9)
        art.update(take, pose, rig.orbitPoint(take, pose), false)
        art.world.updateMatrixWorld(true)
        const set = art.world.children.filter(
          (item) => item.visible && item !== art.star,
        )
        for (const key of ['Head', 'Hips', 'LeftFoot', 'RightFoot'] as const) {
          const point = skin.point(key)
          if (Math.abs(point.clone().project(camera).y) > 1) continue
          const ray = point.sub(camera.position)
          sight.far = ray.length() - 0.05
          sight.set(camera.position, ray.normalize())
          expect(
            sight.intersectObjects(set, true).length,
            [index, frame, key].join('/'),
          ).toBe(0)
        }
      }
    }
  } finally {
    art.dispose()
  }
})

it('matches the Blender handoff and flags a grip outside the rig radius', () => {
  const draft = setKeys(
    emptyTake(120),
    {
      turn: 4,
      bow: 12,
      twist: 5,
      lean: 3,
      nod: 24,
      look: 10,
      rise: -1,
      liftL: 18,
      openL: 15,
      swivelL: -8,
      bendL: 48,
      rollL: 100,
      wristL: 10,
      gripL: 11,
    },
    32,
  )
  const floor = {
    L: [{ start: 0, end: 120, x: 164, z: 34, yaw: 0 }],
    R: [{ start: 0, end: 120, x: -164, z: 34, yaw: 0 }],
    clearance: 60,
  }
  const grasp = {
    side: 'L' as const,
    x: 370,
    y: 1230,
    z: 408,
    start: 24,
    touch: 32,
    lift: 37,
    end: 47,
  }
  const contacts = { version: 'contacts/1' as const, floor, grasp }
  const t = performanceSchema.parse({ ...draft, contacts })
  // Evaluated from the native 56-bone rig under the identical control pose.
  for (const f of [32, 37, 32]) {
    const pose = rig.pose(t, f)
    expect(
      skin
        .point('LeftHand')
        .distanceTo(new Vector3(0.34293282, 1.11538458, 0.32392281)),
    ).toBeLessThan(0.00008)
    expect(
      skin.point('LeftFoot').distanceTo(new Vector3(0.164, 0.081424845, 0.034)),
    ).toBeLessThan(0.00008)
    expect(
      rig.orbitPoint(t, pose).distanceTo(new Vector3(0.37, 1.23, 0.408)),
    ).toBeLessThan(0.00008)
    expect(Math.max(...Object.values(rig.errors))).toBeLessThan(0.08)
  }
  rig.pose(
    { ...t, contacts: { ...contacts, grasp: { ...grasp, x: 1840 } } },
    32,
  )
  expect(rig.errors.grasp).toBeGreaterThan(900)
  const clipped = {
    ...t,
    frames: 2,
    tracks: {},
    contacts: { ...contacts, clock: { span: 120, ticks: [31, 32] } },
  }
  rig.pose(clipped, 0)
  expect(rig.errors.grasp).toBeUndefined()
  rig.pose(clipped, 1)
  expect(rig.errors.grasp).toBeDefined()
  rig.pose(original, 0)
  expect(rig.errors).toEqual({})
})

it('keeps the supporting foot planted throughout a swing and every seek', () => {
  const t = performanceSchema.parse({
    ...emptyTake(72),
    contacts: {
      version: 'contacts/1',
      floor: {
        clearance: 80,
        L: [
          { start: 0, end: 8, x: 164, z: -236, yaw: 0 },
          { start: 36, end: 72, x: 164, z: 34, yaw: 6 },
        ],
        R: [{ start: 0, end: 72, x: -164, z: 34, yaw: 0 }],
      },
    },
  })
  for (const f of [0, 21, 35, 36, 71, 0, 22]) {
    rig.pose(t, f)
    expect(rig.errors.R).toBeLessThan(0.08)
    if (f >= 8 && f < 36) expect(rig.errors.L).toBeUndefined()
    else expect(rig.errors.L).toBeLessThan(0.08)
    if (f === 21) expect(skin.point('LeftFoot').y).toBeGreaterThan(0.156)
  }
})

it('measures the actual weighted soles across stature and turns without sinking into the set', () => {
  const boot = skin.layers.find((l) => l.fabric.name === 'Boot')!.mesh
  for (const height of [90, 100, 112]) {
    const t = performanceSchema.parse({
      ...emptyTake(72),
      look: { ...original.look, height },
      contacts: {
        version: 'contacts/1',
        floor: {
          clearance: 50,
          L: [{ start: 0, end: 72, x: 164, z: 34, yaw: 15 }],
          R: [{ start: 0, end: 72, x: -164, z: 34, yaw: -18 }],
        },
      },
    })
    const initial = new Map<number, Vector3>()
    for (const f of [0, 16, 71, 12]) {
      rig.pose(t, f)
      skin.root.updateMatrixWorld(true)
      const position = boot.geometry.getAttribute('position')
      const below = [Infinity, Infinity]
      for (let i = 0; i < position.count; i++) {
        const p = boot.getVertexPosition(i, new Vector3())
        const side = p.x > 0 ? 0 : 1
        below[side] = Math.min(below[side], p.y)
        if (!f && p.y < 0.003) initial.set(i, p)
        else if (initial.has(i))
          expect(p.distanceTo(initial.get(i)!)).toBeLessThan(0.00001)
      }
      expect(initial.size).toBeGreaterThan(24)
      for (const y of below) expect(Math.abs(y)).toBeLessThan(0.00001)
    }
  }
})
