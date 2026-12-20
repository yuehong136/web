import type { ProjectAsset, SeriesRow, SeriesSheet } from '@/api/image-series'

export function referencesTo(asset: ProjectAsset, rows: SeriesRow[]) {
  const isBackground = asset.role === 'background'
  if (!isBackground && asset.role !== 'product' && asset.role !== 'original')
    return []
  return rows.filter((row) =>
    isBackground
      ? row.background_id === asset.id
      : Object.values(row.products).includes(asset.id),
  )
}

// Match by immutable source and layer identity, never by title or z-order.
// Choosing a newer pin edits one sheet. It does not move or release the pin.
export function newerPin(current: ProjectAsset, pins: ProjectAsset[]) {
  return pins
    .filter(
      (asset) =>
        asset.artwork_id === current.artwork_id &&
        asset.layer_id === current.layer_id &&
        asset.role === current.role &&
        asset.number > current.number,
    )
    .sort((a, b) => b.number - a.number)[0]
}

export function switchPin(
  sheet: SeriesSheet,
  current: ProjectAsset,
  next: ProjectAsset,
) {
  if (!newerPin(current, [next])) return sheet
  const rows = new Set(referencesTo(current, sheet.rows))
  if (!rows.size) return sheet
  return {
    ...sheet,
    rows: sheet.rows.map((row) => {
      if (!rows.has(row)) return row
      if (current.role === 'background')
        return { ...row, background_id: next.id }
      const products = { ...row.products }
      for (const [key, pin] of Object.entries(products)) {
        if (pin === current.id) products[key] = next.id
      }
      return { ...row, products }
    }),
  }
}
