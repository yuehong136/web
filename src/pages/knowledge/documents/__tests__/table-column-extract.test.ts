import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { utils, write } from 'xlsx'
import { extractTableColumns } from '../table-column-extract'

function excelFile(name: string, buffer: ArrayBuffer) {
  const file = new File([buffer], name)
  Object.defineProperty(file, 'arrayBuffer', { value: async () => buffer })
  return file
}

describe('table header extraction', () => {
  it.each(['headers.xls', 'headers.xlsx', 'headers-cp936.xls'])(
    'reads real %s headers without creating a preview',
    async (name) => {
      const bytes = Uint8Array.from(
        readFileSync(
          `src/pages/knowledge/documents/__tests__/fixtures/${name}`,
        ),
      )
      expect(await extractTableColumns(excelFile(name, bytes.buffer))).toEqual([
        'shared',
        'a.b',
        '区域',
      ])
      expect(document.querySelector('.vue-office-excel')).toBeNull()
    },
  )

  it('uses only the first row of the first worksheet', async () => {
    const workbook = utils.book_new(
      utils.aoa_to_sheet([['A', 'B'], ['body']]),
      'First',
    )
    utils.book_append_sheet(workbook, utils.aoa_to_sheet([['other']]), 'Second')
    const file = excelFile('multiple.xlsx', write(workbook, { type: 'array' }))

    await expect(extractTableColumns(file)).resolves.toEqual(['A', 'B'])
  })

  it('rejects merged and ambiguous duplicate Excel headers', async () => {
    const merged = utils.aoa_to_sheet([['Group', '', 'Value']])
    merged['!merges'] = [utils.decode_range('A1:B1')]
    const duplicates = utils.aoa_to_sheet([['shared', ' shared ']])
    for (const sheet of [merged, duplicates]) {
      const workbook = utils.book_new(sheet, 'First')
      const file = excelFile(
        'ambiguous.xlsx',
        write(workbook, { type: 'array' }),
      )
      await expect(extractTableColumns(file)).rejects.toThrow()
    }
  })

  it('preserves quoted and dotted column names and reads only the header', async () => {
    expect(
      await extractTableColumns(
        new File(['"full,name",a.b,区域\nprivate,2,3'], 'table.csv'),
      ),
    ).toEqual(['full,name', 'a.b', '区域'])
  })
  it('rejects ambiguous duplicate names instead of silently assigning different columns one role', async () => {
    await expect(
      extractTableColumns(new File(['a,a\n1,2'], 'table.csv')),
    ).rejects.toThrow()
    await expect(
      extractTableColumns(new File(['\n'], 'empty.csv')),
    ).rejects.toThrow()
  })
})
