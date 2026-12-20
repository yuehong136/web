import { parse } from 'papaparse'
import type { SeriesRow } from '@/api/image-series'
import {
  newRow,
  printable,
  validName,
  type SeriesField,
} from '@/pages/images/series-sheet'

export const maxImportBytes = 256 * 1024
export type ImportError = 'tooMany' | 'badFile' | 'mapping' | 'tooLarge'
export type Columns = { name: string; key: string; role: string }[]
export function headings(
  fields: SeriesField[],
  alias: string,
  label: (field: SeriesField, index: number) => string,
): Columns {
  return [
    { name: alias, key: 'alias', role: 'alias' },
    ...fields.map((field, index) => ({
      name: label(field, index),
      key: field.id,
      role: field.role,
    })),
  ]
}
const clean = (s: string) => s.trim().toLowerCase()
export function readTable(raw: string, columns: Columns) {
  const source = raw.replace(/^\uFEFF/, '').replaceAll(/\r\n?/g, '\n')
  if (!source.trim()) return null
  if (new TextEncoder().encode(source).length > maxImportBytes)
    return 'tooLarge'
  const result = parse<string[]>(source, {
    delimiter: source.includes('\t') ? '\t' : ',',
    skipEmptyLines: 'greedy',
    preview: 12,
    dynamicTyping: false,
  })
  const data = result.data
  if (data.length > 11) return 'tooMany'
  if (
    result.errors.length ||
    !data.length ||
    !data[0].length ||
    data[0].length > 64 ||
    data.some(
      (row) => row.length !== data[0].length || row.some((v) => !printable(v)),
    )
  )
    return 'badFile'
  // Values are strings only. Do not evaluate formulas, unescape links or fetch assets.
  const keys = data[0].map(clean)
  const matches = columns.map((c, i) =>
    keys.findIndex(
      (name) =>
        name === clean(c.name) ||
        name === c.role ||
        (i === 0 && ['name', '行名', '名称', '别名'].includes(name)) ||
        (c.role === 'headline' && ['title', '标题'].includes(name)) ||
        (c.role === 'date' && name === '日期'),
    ),
  )
  const header = matches.some((index) => index >= 0)
  const map = header
    ? matches
    : columns.map((_, i) => {
        const idx = data[0].length === columns.length - 1 ? i - 1 : i
        return idx < data[0].length ? idx : -1
      })
  return { data, map, header }
}
export function mapTable(
  data: string[][],
  header: boolean,
  columns: Columns,
  map: number[],
): SeriesRow[] | ImportError {
  const active = map.filter((i) => i >= 0)
  if (
    map.length !== columns.length ||
    !map.slice(1).some((i) => i >= 0) ||
    new Set(active).size !== active.length ||
    map.some((n) => !Number.isInteger(n) || n < -1 || n >= data[0].length)
  )
    return 'mapping'
  const lines = data.slice(header ? 1 : 0)
  if (!lines.length) return 'badFile'
  if (lines.length > 10) return 'tooMany'
  const rows = []
  for (const [i, line] of lines.entries()) {
    const row = newRow(i)
    const alias = line[map[0]]?.trim()
    if (alias) {
      if (!validName(alias)) return 'badFile'
      row.alias = alias
    }
    for (let j = 1; j < columns.length; j++) {
      if (map[j] < 0) continue
      const v = line[map[j]]
      if ([...v].length > 4096) return 'tooLarge'
      row.values[columns[j].key] = v
    }
    rows.push(row)
  }
  return rows
}
