// @vitest-environment node
import { readFileSync } from 'node:fs'
import { BufferAttribute, type MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import {
  performanceSchema,
  type PerformanceTake,
  type SurfacePicture,
} from '@/api/creative-performance'
import { crop, picturesOf, sheetOf } from '@/pages/creative/stage/cloth'
import { emptyTake } from '@/pages/creative/stage/curves'
import { Kinematics } from '@/pages/creative/stage/kinematics'
import { ActorSkin } from '@/pages/creative/stage/skin'

const id = (n: number) => n.toString(16).repeat(32)
const dressed = (...surfaces: SurfacePicture[]): PerformanceTake => {
  const take = emptyTake(48)
  return { ...take, look: { ...take.look, surfaces } }
}

// The render service checks the same table, so the preview and the film cut one piece of cloth.
it.each([
  [1920, 640, 1092, 365, 2, 0, 1917, 640],
  [1000, 1000, 1092, 365, 0, 333, 1000, 667],
  [1920, 1080, 543, 365, 156, 0, 1763, 1080],
  [10, 4000, 1109, 370, 0, 1998, 10, 2001],
  [4000, 1, 1109, 370, 1998, 0, 2001, 1],
  [1, 1, 543, 365, 0, 0, 1, 1],
])('cuts %i×%i for a %i×%i sheet', (w, h, across, down, l, t, r, b) => {
  const box = crop(w, h, [across, down])
  expect([box.x, box.y, box.x + box.w, box.y + box.h]).toEqual([l, t, r, b])
})

it('accepts only a whole, moderate sheet from the figure', () => {
  expect(sheetOf({ size: [1092, 365], regions: [] })).toEqual([1092, 365])
  for (const bad of [
    undefined,
    { size: [1092] },
    { size: ['1092', 365] },
    { size: [10.5, 9] },
    { size: [0, 9] },
    { size: [1200, 365] },
  ])
    expect(sheetOf(bad)).toBeUndefined()
})

it('stores one picture per part and leaves an earlier look as it was', () => {
  const plain = emptyTake(48)
  expect(performanceSchema.parse(plain)).toEqual(plain)
  expect('surfaces' in performanceSchema.parse(plain).look).toBe(false)
  const a = { part: 'SilkBanner', image: id(1) }
  const b = { part: 'ArmorPlate', image: id(2), metallic: 30, roughness: 0 }
  const take = dressed(a, b)
  expect(performanceSchema.parse(take)).toEqual(take)
  expect(picturesOf([take, null, plain, take])).toEqual([id(1), id(2)])
  for (const bad of [
    dressed(),
    dressed(a, a),
    dressed({ ...a, part: 'Silk/Banner' }),
    dressed({ ...a, image: 'https://example.com/a.png' }),
    dressed({ ...b, metallic: 101 }),
  ])
    expect(performanceSchema.safeParse(bad).success).toBe(false)
})

let skin: ActorSkin, rig: Kinematics
const picture = (width: number) =>
  ({ width, height: 100, close() {} }) as ImageBitmap
beforeAll(async () => {
  const data = readFileSync('src/assets/creative/lan-1.glb')
  const { scene } = await new GLTFLoader().parseAsync(
    Uint8Array.from(data).buffer,
    '',
  )
  // Lay two parts flat the way the second published figure does: cut along
  // an edge, repeat its vertices and describe the sheet on the mesh.
  scene.traverse((o) => {
    if (!('geometry' in o) || !/(SilkBanner|ArmorPlate)$/.test(o.name)) return
    const g = o.geometry as import('three').BufferGeometry
    const old = g.getAttribute('position').count
    for (const [name, attribute] of Object.entries(g.attributes)) {
      const { array, itemSize, normalized } = attribute as BufferAttribute
      const longer = new (array.constructor as typeof Float32Array)(
        array.length + 3 * itemSize,
      )
      longer.set(array)
      for (let i = 0; i < 3; i++)
        for (let k = 0; k < itemSize; k++)
          longer[(old + i) * itemSize + k] =
            array[g.index!.getX(i) * itemSize + k]
      g.setAttribute(name, new BufferAttribute(longer, itemSize, normalized))
    }
    for (let i = 0; i < 3; i++) g.index!.setX(i, old + i)
    g.setAttribute(
      'uv',
      new BufferAttribute(new Float32Array(2 * old + 6).fill(0.5), 2),
    )
    o.userData.surface = { size: [1092, 365] }
    o.userData.part = o.name.replace('Lan_', '')
  })
  skin = new ActorSkin(scene)
  rig = new Kinematics(skin)
  vi.stubGlobal('document', {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({ fillRect() {}, drawImage() {} }),
    }),
  })
})
afterEach(() => skin.wear(new Map()))
afterAll(() => {
  skin?.destroy()
  vi.unstubAllGlobals()
})
const layer = (part: string) => skin.layers.find((l) => l.part === part)!
const shown = (part: string) =>
  layer(part).mesh.material as MeshStandardMaterial

it('lists what the figure can wear with its own finish', () => {
  expect(skin.fabrics.map((f) => f.part).sort()).toEqual([
    'ArmorPlate',
    'SilkBanner',
  ])
  const armor = skin.fabrics.find((f) => f.part === 'ArmorPlate')!
  expect(armor).toMatchObject({ sheet: [1092, 365], metal: 59, rough: 36 })
})

it('puts a picture on one part when it arrives and takes it off again', () => {
  const take = dressed({ part: 'SilkBanner', image: id(1), metallic: 20 })
  rig.pose(take, 0)
  // The picture is still loading. The figure keeps its own banner.
  expect(shown('SilkBanner')).toBe(layer('SilkBanner').fabric)
  skin.wear(new Map([[id(1), picture(300)]]))
  rig.pose(take, 0)
  const worn = shown('SilkBanner')
  expect(worn).not.toBe(layer('SilkBanner').fabric)
  expect(worn).toMatchObject({ vertexColors: false, metalness: 0.2 })
  expect(worn.roughness).toBe(layer('SilkBanner').fabric.roughness)
  expect(worn.color.getHex()).toBe(0xffffff)
  expect(worn.name).toBe(layer('SilkBanner').fabric.name)
  expect(worn.map).toMatchObject({ flipY: false })
  for (const l of skin.layers)
    if (l.part !== 'SilkBanner') expect(l.mesh.material).toBe(l.fabric)
  rig.pose(emptyTake(48), 0)
  expect(shown('SilkBanner')).toBe(layer('SilkBanner').fabric)
})

it('swaps two compared looks without cutting the cloth again', () => {
  const a = dressed({ part: 'ArmorPlate', image: id(1) })
  const b = dressed({ part: 'ArmorPlate', image: id(2) })
  skin.wear(
    new Map([
      [id(1), picture(300)],
      [id(2), picture(400)],
    ]),
  )
  rig.pose(a, 0)
  const first = shown('ArmorPlate').map
  rig.pose(b, 0)
  expect(shown('ArmorPlate').map).not.toBe(first)
  rig.pose(a, 0)
  expect(shown('ArmorPlate').map).toBe(first)
  // Weight inspection hides the picture and gives it back.
  rig.pose(a, 0, 'LeftArm', true)
  expect(shown('ArmorPlate').map).toBeFalsy()
  rig.pose(a, 0)
  expect(shown('ArmorPlate').map).toBe(first)
})

it('releases a picture that was replaced or lost', () => {
  const take = dressed({ part: 'ArmorPlate', image: id(1) })
  skin.wear(new Map([[id(1), picture(300)]]))
  rig.pose(take, 0)
  const old = shown('ArmorPlate').map!
  const dispose = vi.spyOn(old, 'dispose')
  skin.wear(new Map([[id(1), picture(200)]]))
  rig.pose(take, 0)
  expect(dispose).toHaveBeenCalledOnce()
  expect(shown('ArmorPlate').map).not.toBe(old)
  skin.wear(new Map())
  rig.pose(take, 0)
  expect(shown('ArmorPlate')).toBe(layer('ArmorPlate').fabric)
})

it('keeps the light smooth across a cut after the figure is reshaped', () => {
  const take = emptyTake(48)
  rig.pose({ ...take, look: { ...take.look, height: 108 } }, 0)
  const g = layer('ArmorPlate').mesh.geometry
  const [position, normal] = [
    g.getAttribute('position'),
    g.getAttribute('normal'),
  ]
  const count = position.count
  for (let i = count - 3; i < count; i++) {
    let twin = 0
    while (
      [0, 1, 2].some(
        (k) => position.getComponent(twin, k) !== position.getComponent(i, k),
      )
    )
      twin++
    expect(twin).toBeLessThan(count - 3)
    for (let k = 0; k < 3; k++)
      expect(normal.getComponent(i, k)).toBe(normal.getComponent(twin, k))
  }
})
