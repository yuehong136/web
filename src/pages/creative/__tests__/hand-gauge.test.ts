// @vitest-environment node
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { expect, it } from 'vitest'
import { alignedHands, handPoints } from '@/pages/creative/stage/hand-gauge'
import { isHand, propHidden } from '@/pages/creative/stage/inspection'
import { Scenery } from '@/pages/creative/stage/scenery'
import { Kinematics } from '@/pages/creative/stage/kinematics'
import { ActorSkin } from '@/pages/creative/stage/skin'
import { emptyTake, setKeys } from '@/pages/creative/stage/curves'

it('measures the selected third joint in space, including motion directly into the lens', () => {
  const origin = handPoints({ point: () => new Vector3() }, 'LeftHand')
  const edit = handPoints(
    {
      point: (name) =>
        name === 'LeftHandThumb3' ? new Vector3(0, 0, 0.013) : new Vector3(),
    },
    'LeftHand',
  )
  for (const zoom of [0.5, 1, 2.5]) {
    const direction = new Vector3(0, 0, 2)
    const gauge = alignedHands(
      origin,
      edit,
      'LeftHand',
      'Thumb',
      560,
      300,
      zoom,
      direction,
    )
    expect(gauge.mm).toBeCloseTo(13, 8)
    const a = gauge.overlay('before').paths[1][3]
    const b = gauge.overlay('after').paths[1][3]
    expect(b.x - a.x).toBeCloseTo(280)
    expect(b.y - a.y).toBeCloseTo(0)
    expect(direction.toArray()).toEqual([0, 0, 2])
    expect(
      alignedHands(origin, edit, 'LeftHand', 'Index', 560, 300, zoom).mm,
    ).toBe(0)
  }
})

it.each([
  [393, 607],
  [749, 387],
  [320, 152],
])(
  'keeps both poses inside a common gate of %i by %i at 1x, preserving translation',
  (width, height) => {
    const first = handPoints(
      { point: () => new Vector3(0.1, 0, 0) },
      'RightHand',
    )
    const next = handPoints(
      { point: () => new Vector3(0.34, 0.07, 0) },
      'RightHand',
    )
    const gauge = alignedHands(
      first,
      next,
      'RightHand',
      'Ring',
      width,
      height,
      1,
      new Vector3(0, 0, 1),
    )
    expect(gauge.mm).toBeCloseTo(250, 6)
    const centers = ['before', 'after'].map((_, i) => {
      const {
        paths,
        bounds: [x, y, w, h],
        focus,
      } = gauge.overlay(i === 0 ? 'before' : 'after')
      expect(focus).toBe(4)
      const v = paths[focus][3]
      expect(v.x).toBeGreaterThan(x)
      expect(v.y).toBeGreaterThan(y)
      expect(v.x).toBeLessThan(x + w)
      expect(v.y).toBeLessThan(y + h)
      return [v.x - (x + w / 2), v.y - (y + h / 2)]
    })
    expect(centers[1][0]).toBeGreaterThan(0)
    expect(centers[1][1]).toBeLessThan(0)
    expect(centers[1][0]).toBeCloseTo(-centers[0][0])
    expect(centers[1][1]).toBeCloseTo(-centers[0][1])
  },
)
it('reads the authored bones, keeps the reference after reposing and leaves the other hand still', async () => {
  const bytes = readFileSync('src/assets/creative/lan-1.glb')
  const file = await new GLTFLoader().parseAsync(
    Uint8Array.from(bytes).buffer,
    '',
  )
  const skin = new ActorSkin(file.scene)
  const rig = new Kinematics(skin)
  try {
    const original = emptyTake(120)
    const set = new Scenery()
    try {
      const pose = rig.pose(original, 30)
      const update = (isolate = false) =>
        set.update(
          original,
          pose,
          rig.orbitPoint(original, pose),
          false,
          isolate,
        )
      const visible = () => set.world.children.filter((child) => child.visible)
      update()
      const initial = visible()
      update(true)
      expect(set.world.background).not.toBeNull()
      expect(visible().length).toEqual(initial.length - 1)
      update()
      expect(set.world.background).toBeNull()
      expect(visible()).toEqual(initial)
    } finally {
      set.dispose()
    }
    const edited = setKeys(original, { gripL: 64, rollL: 37, wristL: 13 }, 30)
    const source = JSON.stringify([original, edited])
    rig.pose(original, 30)
    const left = handPoints(skin, 'LeftHand'),
      right = handPoints(skin, 'RightHand')
    const start = skin.point('LeftHandPinky3')
    rig.pose(edited, 30)
    const end = skin.point('LeftHandPinky3')
    const a = alignedHands(
      left,
      handPoints(skin, 'LeftHand'),
      'LeftHand',
      'Pinky',
      664,
      344,
      1,
    )
    const b = alignedHands(
      right,
      handPoints(skin, 'RightHand'),
      'RightHand',
      'Pinky',
      664,
      344,
      1,
    )
    expect(a.mm).toBeGreaterThan(1)
    expect(a.mm).toBeCloseTo(start.distanceTo(end) * 1000, 6)
    expect(b.mm).toBeCloseTo(0, 6)
    expect(a.overlay('after').paths.map((line) => line.length)).toEqual([
      2, 4, 4, 4, 4, 4,
    ])
    expect(JSON.stringify([original, edited])).toBe(source)
  } finally {
    skin.destroy()
  }
})
it('restores the loupe prop preference when leaving the hand view', () => {
  const normal = { joint: 'LeftHand', zoom: 1, hideProp: true } as const
  expect(isHand(normal.joint)).toBe(true)
  expect(isHand('Spine2')).toBe(false)
  expect(
    propHidden({
      ...normal,
      gauge: { finger: 'Index', bones: true, showProp: true },
    }),
  ).toBe(false)
  expect(propHidden(normal)).toBe(true)
})
