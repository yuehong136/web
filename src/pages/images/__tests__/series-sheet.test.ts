import { describe, it, expect } from 'vitest'
import { headings, readTable, mapTable } from '@/pages/images/series-import'
import {
  change,
  effective,
  history,
  issue,
  linked,
  move,
  newRow,
  positionIssue,
  readyBoard,
  record,
  rowContent,
  toggle,
  type SeriesField,
} from '@/pages/images/series-sheet'
import type { SeriesSheet } from '@/api/image-series'

const title: SeriesField = {
  id: 'a'.repeat(32),
  role: 'headline',
  value: 'default',
  overrides: { wide: 'banner' },
  movable: true,
}
const date: SeriesField = { ...title, id: 'b'.repeat(32), role: 'date' }
const columns = headings([title, date], 'Alias', (f) => f.role)
const make = (): SeriesSheet => ({
  schema_version: 1,
  name: 'Tour',
  rows: [newRow(0), newRow(1)],
})
describe('stable rows, explicit overrides and local history', () => {
  it('routes bounds errors to position controls and leaves invalid copy editable', () => {
    expect(
      ['layer_outside', 'invalid_geometry', 'text_overlap'].every(
        positionIssue,
      ),
    ).toBe(true)
    expect(
      ['field_required', 'unsupported_glyph', 'text_overflow'].some(
        positionIssue,
      ),
    ).toBe(false)
  })
  it('only selects checked formats without errors or warnings as ready', () => {
    expect(readyBoard({ error: null, warnings: [] })).toBe(true)
    expect(readyBoard({ error: null, warnings: ['safe_area'] })).toBe(false)
    expect(readyBoard({ error: 'field_required', warnings: [] })).toBe(false)
    expect(readyBoard()).toBe(false)
  })
  it('skips existing auto-numbered names after deleting or reordering rows', () => {
    const rows = [newRow(1), newRow(2)]
    expect(newRow(rows.length, rows).alias).toBe('04')
  })
  it('keeps geometry, visibility and text independent when re-linking a title', () => {
    const first = newRow(0)
    const id = title.id
    expect(first.id).toMatch(/^[a-f0-9]{32}$/)
    expect(effective(first, title, 'wide')).toBe('banner')
    const point = { x: 0.4, y: 0.6, scale: 1 }
    const offset = change(first, 'wide', 'positions', id, point)
    const hidden = change(offset, 'wide', 'visibility', date.id, false)
    const standalone = change(hidden, 'wide', 'values', id, 'only here')
    const shared = change(standalone, undefined, 'values', id, 'next')
    expect(linked(shared, id)).toEqual(['square', 'story'])
    expect(effective(shared, title, 'wide')).toBe('only here')
    expect(effective(shared, title, 'story')).toBe('next')
    const synced = change(shared, 'wide', 'values', id, undefined)
    expect(effective(synced, title, 'wide')).toBe('next')
    expect(synced.overrides).toEqual(hidden.overrides)
    expect(first.overrides).toEqual({})
    expect(
      change(offset, 'wide', 'positions', id, undefined).overrides,
    ).toEqual({})
  })
  it('keeps proof identity on alias, order and checkbox edits only', () => {
    const { rows } = make()
    const r = rows[0]
    const other = move(rows, 0, 1)
    const reduced = toggle({ ...r, alias: 'West' }, 'wide')
    expect(other[1]).toBe(r)
    expect(reduced.selected).toEqual(['square', 'story'])
    expect(rowContent(reduced)).toBe(rowContent(r))
    expect(rowContent({ ...r, background_id: '1' })).not.toBe(rowContent(r))
    expect(rowContent(change(r, 'story', 'values', title.id, ''))).not.toBe(
      rowContent(r),
    )
    expect(move(rows, 0, -1)).toBe(rows)
  })
  it('undoes a whole import and groups keystrokes without losing the other row', () => {
    const initial = make()
    const edit = record(history(initial), {
      sheet: { ...initial, name: 'a' },
      group: 'name',
    })
    const next = record(edit, {
      sheet: { ...initial, name: 'ab' },
      group: 'name',
    })
    const imported = record(next, { sheet: make() })
    expect(record(imported, 'undo').current).toEqual(next.current)
    expect(record(record(imported, 'undo'), 'redo').current).toBe(
      imported.current,
    )
    expect(record(next, 'undo').current).toBe(initial)
  })
  it('rejects unsavable aliases and control codes while allowing incomplete fields', () => {
    const sheet = make()
    expect(issue({ ...sheet, name: ' ' })).toBe('invalidName')
    sheet.rows[0].values[title.id] = ''
    expect(issue(sheet)).toBeUndefined()
    sheet.rows[0].values[title.id] = '\u200f'
    expect(issue(sheet)).toBe('badText')
  })
})
describe('UTF-8 text import', () => {
  it('maps reordered localized headers and retains line breaks and literal formulas', () => {
    const table = readTable(
      '\uFEFF日期,标题,行名,ignored\r\n0012,"Cedar,\r\nBay",N,https://example.org\r\n=1+2,,W,x',
      columns,
    )
    if (typeof table !== 'object' || !table) throw Error('table')
    const result = mapTable(table.data, table.header, columns, table.map)
    if (!Array.isArray(result)) throw Error(result)
    expect(
      result.map((r) => [r.alias, r.values[title.id], r.values[date.id]]),
    ).toEqual([
      ['N', 'Cedar,\nBay', '0012'],
      ['W', '', '=1+2'],
    ])
    expect(result[0].products).toEqual({})
    expect(result[0].id).not.toBe(result[1].id)
  })
  it('supports headerless pasted columns, explicit mapping and template defaults', () => {
    const table = readTable('A\t01\nB\t02', columns)
    if (typeof table !== 'object' || !table) throw Error('table')
    expect(table.map).toEqual([-1, 0, 1])
    expect(mapTable(table.data, false, columns, [0, 1, 1])).toBe('mapping')
    const result = mapTable(table.data, false, columns, [-1, 0, -1])
    if (!Array.isArray(result)) throw Error(result)
    expect(result[1]).toMatchObject({
      alias: '02',
      values: { [title.id]: 'B' },
    })
    expect(result[1].values[date.id]).toBeUndefined()
  })
  it('fails closed on ragged, malformed, oversized and excessive inputs', () => {
    for (const sample of [
      'a,b\nc',
      '"unfinished',
      'test\u0000',
      'bad\tdata\n2',
    ])
      expect(readTable(sample, columns)).toBe('badFile')
    expect(readTable('a'.repeat(262145), columns)).toBe('tooLarge')
    expect(readTable('a,b\n'.repeat(12), columns)).toBe('tooMany')
    expect(
      mapTable(Array(11).fill(['a', 'b']), false, columns, [-1, 0, 1]),
    ).toBe('tooMany')
  })
})
