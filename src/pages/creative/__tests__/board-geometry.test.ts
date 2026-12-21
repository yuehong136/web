import { expect, it } from 'vitest'
import { cutSchema } from '@/api/creative-document'
import { opaqueRows, placeImage, resizeImage } from '../board-geometry'
import { newLayer } from '../edit-policy'

it('retains the pin on drag and resizes relative to it in wide and tall frames', () => {
  const image = newLayer('image', {
    x: -40,
    y: 50,
    width: 300,
    height: 200,
    pivot: { x: 250, y: 700, angle: -41 },
  })
  for (const size of [
    [1280, 720],
    [720, 1280],
  ] as [number, number][]) {
    const { x, y, rotation } = placeImage(image, size)
    expect(rotation).toBe(-41)
    expect(resizeImage(image, size, x, y, 1, 1)).toEqual({
      x: -40,
      y: 50,
      width: 300,
      height: 200,
    })
    expect(
      resizeImage(image, size, x + size[0] / 10, y + size[1] / 20, 2, 1.5),
    ).toEqual({ x: -15, y: 30, width: 600, height: 300 })
  }
})
it('does not let transparent gaps or weak glow cover other image layers', () => {
  const bytes = new Uint8ClampedArray(
    [0, 100, 200, 1, 255, 0, 0, 0, 0, 0, 32, 31, 48, 0, 0].flatMap((v) => [
      1,
      1,
      1,
      v,
    ]),
  )
  expect(opaqueRows(bytes, 5, 3)).toEqual([
    [1, 0, 2],
    [4, 0, 1],
    [0, 2, 1],
    [2, 2, 1],
  ])
})
it('only normalizes pins for images with valid local coordinates', () => {
  const layer = newLayer('image', {
    asset_id: '1'.repeat(32),
    pivot: { x: 0, y: 1000, angle: 180 },
  })
  const test = (patch: object) =>
    cutSchema.safeParse({
      schema_version: 'studio/1',
      format: 'wide',
      clips: [],
      shots: [],
      audio: [],
      board: {
        format: 'wide',
        color: '#abcdef',
        layers: [{ ...layer, ...patch }],
      },
    }).success
  expect(test({})).toBe(true)
  expect(test({ pivot: { ...layer.pivot, angle: -181 } })).toBe(false)
  expect(test({ pivot: { ...layer.pivot, x: -1 } })).toBe(false)
  expect(test({ kind: 'rect', asset_id: null })).toBe(false)
})
