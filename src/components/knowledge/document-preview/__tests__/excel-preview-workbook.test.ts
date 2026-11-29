import { readFileSync } from 'node:fs'
import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { read } from 'xlsx'
import {
  isLegacyExcelWorkbook,
  prepareExcelPreview,
} from '../components/excel-preview-workbook'

const FIXTURES = 'src/pages/knowledge/documents/__tests__/fixtures'
const MAIN_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const WORKBOOK = 'xl/workbook.xml'
const WORKSHEET = 'xl/worksheets/sheet1.xml'

function sample(name: string) {
  return Uint8Array.from(readFileSync(`${FIXTURES}/${name}`)).buffer
}

describe('Excel preview workbook compatibility', () => {
  it('identifies binary XLS and leaves ordinary workbooks and invalid files alone', async () => {
    const xls = sample('headers.xls')
    const xlsx = sample('headers.xlsx')
    const rawBiff = Uint8Array.of(0x09, 0x02, 0x06, 0x00).buffer
    const truncatedZip = Uint8Array.of(0x50, 0x4b, 0x03, 0x04).buffer

    expect(isLegacyExcelWorkbook(xls)).toBe(true)
    expect(isLegacyExcelWorkbook(rawBiff)).toBe(true)
    expect(isLegacyExcelWorkbook(xlsx)).toBe(false)
    expect(isLegacyExcelWorkbook(truncatedZip)).toBe(false)
    for (const data of [xlsx, truncatedZip]) {
      await expect(prepareExcelPreview(data, '[Image]')).resolves.toBe(data)
    }
  })

  it('converts legacy XLS to XLSX with its original code-page text', async () => {
    const data = await prepareExcelPreview(
      sample('headers-cp936.xls'),
      '[Image]',
    )
    expect(isLegacyExcelWorkbook(data)).toBe(false)
    const workbook = read(data)
    expect(workbook.SheetNames).toEqual(['Table'])
    expect(workbook.Sheets.Table.C1.v).toBe('区域')
  })

  it('normalizes SpreadsheetML element prefixes and preserves unrelated archive parts', async () => {
    const zip = new JSZip()
    zip.file(
      WORKBOOK,
      `<x:workbook xmlns:x="${MAIN_NS}" xmlns:vendor="urn:vendor"><x:sheets><x:sheet name="Data"/></x:sheets><vendor:setting/></x:workbook>`,
    )
    zip.file(
      WORKSHEET,
      `<x:worksheet xmlns:x="${MAIN_NS}"><x:sheetData><x:row r="1"><x:c r="A1"><x:v>42</x:v></x:c></x:row></x:sheetData></x:worksheet>`,
    )
    zip.file('xl/media/sample.png', Uint8Array.of(9, 8, 7))

    const bytes = await zip.generateAsync({ type: 'arraybuffer' })
    const result = await JSZip.loadAsync(
      await prepareExcelPreview(bytes, '[Image]'),
    )
    const workbookXml = await result.file(WORKBOOK)?.async('string')
    const worksheetXml = await result.file(WORKSHEET)?.async('string')
    expect(workbookXml).toContain(`<workbook xmlns="${MAIN_NS}"`)
    expect(workbookXml).toContain('<sheet name="Data"')
    expect(workbookXml).toContain('<vendor:setting')
    expect(worksheetXml).toContain('<c r="A1"><v>42</v></c>')
    expect(
      await result.file('xl/media/sample.png')?.async('uint8array'),
    ).toEqual(Uint8Array.of(9, 8, 7))
    const original = await JSZip.loadAsync(bytes)
    expect(await original.file(WORKBOOK)?.async('string')).toContain(
      '<x:workbook',
    )
  })

  it('replaces just the WPS image cell and its cached error', async () => {
    const zip = new JSZip()
    zip.file(WORKBOOK, `<workbook xmlns="${MAIN_NS}"/>`)
    zip.file('xl/cellimages.xml', '<cellImages/>')
    zip.file(
      WORKSHEET,
      `<worksheet xmlns="${MAIN_NS}"><sheetData><row r="1">
      <c r="A1"><f>SUM(1,2)</f><v>3</v></c>
      <c r="B1" s="2" t="e"><f>_xlfn.DISPIMG("ID_IMAGE",1)</f><v>#NAME?</v></c>
      <c r="C1" t="str"><f>"DISPIMG( is text"</f><v>DISPIMG( is text</v></c>
      </row></sheetData></worksheet>`,
    )

    const bytes = await zip.generateAsync({ type: 'arraybuffer' })
    const result = await JSZip.loadAsync(
      await prepareExcelPreview(bytes, '[图片]'),
    )
    const xml = await result.file(WORKSHEET)?.async('string')
    expect(xml).toContain('<c r="A1"><f>SUM(1,2)</f><v>3</v></c>')
    expect(xml).toContain(
      '<c r="B1" s="2" t="inlineStr"><is><t>[图片]</t></is></c>',
    )
    expect(xml).toContain('<f>"DISPIMG( is text"</f>')
    expect(xml).not.toContain('#NAME?')
    expect(await result.file('xl/cellimages.xml')?.async('string')).toBe(
      '<cellImages/>',
    )
  })
})
