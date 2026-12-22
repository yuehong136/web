import type { Asset, Cut, Format, Layer } from '@/api/creative-document'
import { newLayer } from '@/pages/creative/edit-policy'
import { check, type SceneEdit } from '@/pages/creative/timeline'

// Map a single film aperture inside the board. Fit it once for the whole
// group. Fitting each crop independently would pull small pieces apart.
const aspect: Record<Format, number> = { wide: 16 / 9, tall: 9 / 16, square: 1 }
export function insertPlates(doc: Cut, items: Asset[]): SceneEdit {
  const layers = doc.board.layers
  check(items.length > 0 && items.length + layers.length <= 48, 'object_limit')
  const source = doc.format
  const format = layers.length ? doc.board.format : source
  const ratio = aspect[source] / aspect[format]
  const w = Math.min(1, ratio),
    h = Math.min(1, 1 / ratio)
  const x = (v: number) => Math.round((1 - w) * 500 + w * v)
  const y = (v: number) => Math.round((1 - h) * 500 + h * v)
  const group: Layer[] = items.map(({ origin, id }) => {
    const rect = origin.plate
    check(
      origin.kit === 'stage-frame/1' && rect?.format === source,
      'invalid_media',
    )
    return newLayer('image', {
      asset_id: id,
      x: x(rect.x),
      y: y(rect.y),
      width: x(rect.x + rect.width) - x(rect.x),
      height: y(rect.y + rect.height) - y(rect.y),
    })
  })
  const figure = items.findIndex((a) => a.origin.piece === 'figure')
  return {
    document: {
      ...doc,
      board: { ...doc.board, format, layers: [...layers, ...group] },
    },
    focus: group[figure >= 0 ? figure : group.length - 1].id,
  }
}
