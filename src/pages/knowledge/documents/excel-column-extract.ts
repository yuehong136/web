import { read, set_cptable, utils } from 'xlsx'

export async function extractExcelColumns(
  file: File,
  structured: boolean,
): Promise<string[]> {
  // The ESM build needs the code tables for legacy, non-Unicode XLS files.
  if (/\.xls$/i.test(file.name)) {
    set_cptable(await import('xlsx/dist/cpexcel.full.mjs'))
  }
  const workbook = read(await file.arrayBuffer(), {
    sheets: 0,
    // The structured reader skips leading blank rows. Keep the browser preview bounded.
    sheetRows: structured ? 32 : 1,
  })
  const sheet = workbook.Sheets[workbook.SheetNames[0]]
  if (!sheet) throw new Error('Missing worksheet')
  const rows = new Map<number, Map<number, string>>()
  for (const address of Object.keys(sheet)) {
    if (!/^[A-Z]+\d+$/.test(address)) continue
    const cell = sheet[address]
    if (!cell || cell.t === 'e' || cell.v == null) continue
    const value = String(cell.v).trim()
    if (!value) continue
    const { r, c } = utils.decode_cell(address)
    if (c >= 16384) throw new Error('Invalid spreadsheet column')
    const row = rows.get(r) ?? new Map<number, string>()
    row.set(c, value)
    rows.set(r, row)
  }
  const first = Math.min(...rows.keys())
  const row = rows.get(first)
  if (!row) throw new Error('Missing spreadsheet headers')
  const merges = sheet['!merges']
  if (
    Array.isArray(merges) &&
    merges.some((range) => range?.s?.r <= first + 1)
  ) {
    throw new Error('Complex spreadsheet headers need parser configuration')
  }
  return Array.from(
    { length: Math.max(...row.keys()) + 1 },
    (_, i) => row.get(i) ?? `Column_${i + 1}`,
  )
}
