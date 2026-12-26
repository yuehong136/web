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

  it('still rejects merged headers and assigns unique names to duplicate Excel columns', async () => {
    const merged = utils.aoa_to_sheet([['Group', '', 'Value']])
    merged['!merges'] = [utils.decode_range('A1:B1')]
    const file = excelFile(
      'merged.xlsx',
      write(utils.book_new(merged, 'First'), { type: 'array' }),
    )
    await expect(extractTableColumns(file)).rejects.toThrow()
    const duplicates = utils.aoa_to_sheet([
      ['shared', ' shared ', 'shared_2', null, 'Column_4'],
    ])
    const book = utils.book_new(duplicates, 'First')
    const duplicateFile = excelFile(
      'duplicate.xlsx',
      write(book, { type: 'array' }),
    )
    await expect(extractTableColumns(duplicateFile)).resolves.toEqual([
      'shared',
      'shared_3',
      'shared_2',
      'Column_4',
      'Column_4_2',
    ])
  })

  it('preserves quoted and dotted column names and reads only the header', async () => {
    expect(
      await extractTableColumns(
        new File(['"full,name",a.b,区域\nprivate,2,3'], 'table.csv'),
      ),
    ).toEqual(['full,name', 'a.b', '区域'])
  })
  it('reserved names are not reused by duplicates or empty structured headers', async () => {
    await expect(
      extractTableColumns(new File(['a,a,a_2,a,a_3\n1,2'], 'table.csv')),
    ).resolves.toEqual(['a', 'a_4', 'a_2', 'a_5', 'a_3'])
    await expect(
      extractTableColumns(
        new File(
          ['\ufeff\n\t \na\t a \t\ta_2\t"tab\tname"\n1\t2'],
          'table.TSV',
        ),
        true,
      ),
    ).resolves.toEqual(['a', 'a_3', 'Column_3', 'a_2', 'tab\tname'])
    const workbook = utils.book_new(
      utils.aoa_to_sheet([[], ['x', null, 'x', 'x_2'], ['value']]),
      'First',
    )
    await expect(
      extractTableColumns(
        excelFile('blank.xlsx', write(workbook, { type: 'array' })),
        true,
      ),
    ).resolves.toEqual(['x', 'Column_2', 'x_3', 'x_2'])
  })
  it('rejects blank headers', async () => {
    await expect(
      extractTableColumns(new File(['\n'], 'empty.csv')),
    ).rejects.toThrow()
  })
})
