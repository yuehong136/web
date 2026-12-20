import { expect, it } from 'vitest'
import { cutSchema } from '@/api/creative-document'
import { frameImage, strokeLayer } from '../drawing-scene'
import { tide } from '../windward'

it('keeps a sketch editable with local coordinates near the edge of a vertical canvas', () => {
  const ink = strokeLayer(
    [
      [0, 0],
      [14, 4],
      [20, 200],
    ],
    { tool: 'ink', color: '#555555', size: 15 },
    [720, 1280],
  )
  expect(ink.width).toBeLessThan(100)
  expect(ink.height).toBeLessThan(300)
  const saved = cutSchema.parse({
    schema_version: 'studio/1',
    format: 'wide',
    clips: [],
    shots: [],
    audio: [],
    board: { format: 'tall', color: '#551111', layers: [ink] },
  })
  const [layer] = saved.board.layers
  const [x, y] = layer.points[2]
  expect(Math.round(layer.x + (layer.width * x) / 1000)).toBe(20)
  expect(Math.round(layer.y + (layer.height * y) / 1000)).toBe(200)
})
it('delivers an independent nine-second wave bed at a declared sample rate', () => {
  const data = new DataView(tide())
  expect(data.getUint32(4, true)).toBe(data.byteLength - 8)
  expect(data.getUint32(40, true) / 2 / data.getUint32(24, true)).toBe(9)
})

it('bounds cover handles to the portrait frame and preserves a centered contain image', () => {
  const crop = frameImage('cover', 1600, 900, 720, 1280)
  expect(crop).toMatchObject({ x: 0, y: 0, width: 720, height: 1280 })
  expect(crop.crop?.height).toBeCloseTo(900)
  expect(crop.crop?.width).toBeCloseTo(506.25)
  expect(crop.crop?.x).toBeCloseTo((1600 - 506.25) / 2)
  const fit = frameImage('contain', 1600, 900, 720, 1280)
  expect(fit).toEqual({ x: 0, y: (1280 - 405) / 2, width: 720, height: 405 })
  const wide = frameImage('cover', 900, 1600, 1280, 720)
  expect(wide.crop?.y).toBeCloseTo((1600 - 506.25) / 2)
})
