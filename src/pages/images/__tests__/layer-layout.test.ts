import { describe, expect, it } from 'vitest'
import type { GeneratedImage } from '@/api/image-generations'
import { layerLayout } from '@/pages/images/layer-layout'

function image(
  z: number,
  width: number,
  height: number,
  bounds: number[],
): GeneratedImage {
  const id = String(z).padStart(32, '0')
  return {
    id,
    width,
    height,
    url: '/api/v1/documents/runtime/' + id + '/image',
    name: 'image.png',
    size: 256,
    mime_type: 'image/png',
    layer: { z_index: z, bounds },
  }
}

const base = image(0, 1024, 1024, [0, 0, 1024, 1024])
const cup = image(1, 1183, 886, [127, 357, 1004, 1014])
const title = image(2, 1722, 609, [157, 0, 867, 251])

describe('non-destructive stack preview', () => {
  it('uses output canvas coordinates, independent of input order and source raster sizes', () => {
    const files = [title, base, cup]
    const layout = layerLayout(files)
    expect(layout?.previewable).toBe(true)
    expect(layout?.layers.map((layer) => layer.z)).toEqual([0, 1, 2])
    expect(layout?.layers[1]).toMatchObject({
      left: 127,
      top: 357,
      width: 877,
      height: 657,
      sourceWidth: 1183,
      sourceHeight: 886,
    })
    expect(layout?.layers[2]).toMatchObject({
      left: 157,
      top: 0,
      width: 710,
      height: 251,
    })
    expect(files.map((file) => file.layer?.z_index)).toEqual([2, 0, 1])
  })

  it('leaves incomplete, inconsistent or out-of-canvas sets in file mode', () => {
    for (const files of [
      [base],
      [title, cup],
      [base, { ...title, layer: undefined }],
      [base, { ...title, width: undefined }],
      [base, cup, { ...title, id: cup.id }],
      [base, cup, { ...title, layer: cup.layer }],
      [base, image(1, 100, 100, [0, 0, 1025, 40])],
      [image(0, 1024, 1024, [0, 0, 1000, 1024]), cup],
    ])
      expect(layerLayout(files)).toBeUndefined()
  })

  it('bounds the number, byte size and decoded pixels of simultaneous previews', () => {
    const files = Array.from({ length: 12 }, (_, index) =>
      image(index, 128, 128, [0, 0, 128, 128]),
    )
    expect(layerLayout(files)?.previewable).toBe(true)
    expect(
      layerLayout([...files, image(12, 1, 1, [0, 0, 1, 1])])?.previewable,
    ).toBe(false)
    expect(
      layerLayout([base, { ...cup, size: 32 * 1024 * 1024 }])?.previewable,
    ).toBe(false)
    expect(
      layerLayout([base, { ...cup, width: 6550, height: 4990 }])?.previewable,
    ).toBe(false)
  })
})
