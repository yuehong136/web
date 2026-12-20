import {
  seriesFormats,
  type ImageSeries,
  type SeriesChanges,
  type SeriesFormat,
  type SeriesRow,
  type SeriesSheet,
} from '@/api/image-series'

export const sk = 'studio.images.work.series.'
export const layoutKey = 'studio.images.work.layout.'
export type SeriesField = ImageSeries['fields'][number]
export function positionIssue(error: string | null | undefined) {
  return (
    error === 'layer_outside' ||
    error === 'text_overlap' ||
    error === 'invalid_geometry'
  )
}
export function readyBoard(board?: {
  error: string | null
  warnings: string[]
}) {
  return !!board && !board.error && !board.warnings.length
}
export function newRow(index: number, existing: SeriesRow[] = []): SeriesRow {
  const aliases = new Set(existing.map((row) => row.alias.trim()))
  let alias: string
  do {
    alias = String(++index).padStart(2, '0')
  } while (aliases.has(alias))
  return {
    id: Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join(''),
    alias,
    values: {},
    positions: {},
    visibility: {},
    overrides: {},
    background_id: null,
    products: {},
    selected: [...seriesFormats],
  }
}
export function effective(
  row: SeriesRow,
  field: SeriesField,
  format: SeriesFormat,
) {
  return (
    row.overrides[format]?.values[field.id] ??
    row.values[field.id] ??
    field.overrides[format] ??
    field.value
  )
}
export function linked(row: SeriesRow, id: string) {
  return seriesFormats.filter((f) => row.overrides[f]?.values[id] === undefined)
}
export function change<K extends keyof SeriesChanges>(
  row: SeriesRow,
  format: SeriesFormat | undefined,
  property: K,
  id: string,
  value: SeriesChanges[K][string] | undefined,
): SeriesRow {
  const scope: SeriesChanges = format
    ? (row.overrides[format] ?? { values: {}, positions: {}, visibility: {} })
    : row
  const values: Record<string, SeriesChanges[keyof SeriesChanges][string]> = {
    ...scope[property],
  }
  if (value === undefined) delete values[id]
  else values[id] = value
  if (!format) return { ...row, [property]: values }
  const overrides = { ...row.overrides }
  const next = { ...scope, [property]: values }
  if (Object.values(next).some((v) => Object.keys(v).length))
    overrides[format] = next
  else delete overrides[format]
  return { ...row, overrides }
}
export function toggle(row: SeriesRow, format: SeriesFormat) {
  const selected = seriesFormats.filter(
    (f) => row.selected.includes(f) !== (f === format),
  )
  return { ...row, selected }
}
export function move(rows: SeriesRow[], from: number, to: number) {
  if (
    from < 0 ||
    from >= rows.length ||
    to < 0 ||
    to >= rows.length ||
    from === to
  )
    return rows
  const next = [...rows]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}
export function rowContent(row: SeriesRow) {
  // Neither ordering, selection nor the private label has a visual effect.
  return JSON.stringify([
    row.values,
    row.positions,
    row.visibility,
    row.overrides,
    row.products,
    row.background_id,
  ])
}
export function printable(value: string) {
  return !/[\p{C}\p{Z}]/u.test(value.replaceAll(/[ \n]/g, ''))
}
export function validName(value: string) {
  return (
    !!value.trim() &&
    [...value].length <= 80 &&
    !value.includes('\n') &&
    printable(value)
  )
}
export function issue(sheet: SeriesSheet) {
  if (!validName(sheet.name) || sheet.rows.some((r) => !validName(r.alias)))
    return 'invalidName'
  if (
    sheet.rows.some((r) =>
      [r, ...Object.values(r.overrides)].some((o) =>
        Object.values(o.values).some(
          (v) => !printable(v) || [...v].length > 4096,
        ),
      ),
    )
  )
    return 'badText'
  return ownSheet(sheet) ? undefined : 'tooLarge'
}
export function ownSheet(sheet: SeriesSheet) {
  return (
    new TextEncoder().encode(JSON.stringify({ sheet })).length <= 254 * 1024
  )
}

type History = {
  past: SeriesSheet[]
  current: SeriesSheet
  future: SeriesSheet[]
  group?: string
}
export function history(sheet: SeriesSheet): History {
  return { past: [], current: sheet, future: [] }
}
export type HistoryAction =
  { sheet: SeriesSheet; group?: string } | 'undo' | 'redo'
export function record(doc: History, action: HistoryAction): History {
  const { past, current, future } = doc
  if (action === 'undo')
    return past.length
      ? {
          past: past.slice(0, -1),
          current: past[past.length - 1],
          future: [current, ...future],
        }
      : doc
  if (action === 'redo')
    return future.length
      ? {
          past: [...past, current],
          current: future[0],
          future: future.slice(1),
        }
      : doc
  if (action.sheet === current) return doc
  return {
    past:
      action.group && action.group === doc.group
        ? past
        : [...past.slice(-39), current],
    current: action.sheet,
    future: [],
    group: action.group,
  }
}
