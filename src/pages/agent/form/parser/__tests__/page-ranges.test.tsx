import { expect, it } from 'vitest'
import {
  normalizeParserFormForStore,
  restoreParserForm,
  serializeParserFormForDsl,
} from '../families'
import { parserSchema } from '../schema'

it('round trips PDF ranges across saved legacy cards and direct executable setups', () => {
  const ranges = [
    [4, 4],
    [1, 2],
  ]
  const source = {
    setups: { pdf: { pages: ranges }, doc: { suffix: ['doc'] } },
  }
  const editor = normalizeParserFormForStore(source)
  const pdf = editor.setups.find((card) => card.fileFormat === 'pdf')
  expect(pdf?.pages).toEqual(ranges)
  expect(pdf?.pages).not.toBe(ranges)
  expect(pdf?.pages?.[0]).not.toBe(ranges[0])
  expect(
    editor.setups.find((card) => card.fileFormat === 'doc'),
  ).not.toHaveProperty('pages')
  const graph = restoreParserForm({ setups: editor.setups }, source)
  const saved = serializeParserFormForDsl(parserSchema.parse(graph))
  expect(saved).toHaveProperty('pdf.pages', ranges)
  expect(saved).not.toHaveProperty('doc.pages')
  expect(serializeParserFormForDsl({ pdf: {} })).toHaveProperty('pdf.pages', [
    [1, 100000],
  ])
  expect(
    serializeParserFormForDsl({ ...source, pdf: { pages: [] } }),
  ).toHaveProperty('pdf.pages', [])
  ranges[0]![0] = 3
  expect(saved).toHaveProperty('pdf.pages', [
    [4, 4],
    [1, 2],
  ])
})

it('checks the whole range and never replaces an unsupported selection with the entire upload', () => {
  const parse = (pages: unknown, method = 'DeepDOC') =>
    parserSchema.safeParse({
      setups: [{ fileFormat: 'pdf', pages, parse_method: method }],
    }).success
  for (const bad of [
    '1-2',
    [1, 2],
    [[1]],
    [[1, 2, 3]],
    [
      [1, 2],
      [4, 3],
    ],
    [[0, 1]],
    [[1, 1.5]],
    [[true, 2]],
    [['1', 2]],
  ])
    expect(parse(bad)).toBe(false)
  for (const method of ['DeepDOC', 'plain_text', 'camera@vision'])
    expect(
      parse(
        [
          [1, 2],
          [4, 4],
        ],
        method,
      ),
    ).toBe(true)
  for (const method of [
    'Docling',
    'tcadp parser',
    'MinerU',
    'reader@PaddleOCR',
    'OpenDataLoader',
    'somark',
  ]) {
    expect(parse([[4, 4]], method)).toBe(false)
    expect(parse([[1, 100000]], method)).toBe(true)
    expect(parse([], method)).toBe(true)
  }
})

it('uses the active MinerU layout when a saved PDF also names a local parser', () => {
  const pdf = {
    parse_method: 'deepdoc',
    layout_recognizer: 'reader@MinerU',
    pages: [[2, 2]],
  }
  expect(
    parserSchema.safeParse({ setups: [{ ...pdf, fileFormat: 'pdf' }] }).success,
  ).toBe(false)
  const editor = normalizeParserFormForStore({ pdf })
  expect(editor.setups[0]?.parse_method).toBe('mineru')
  expect(parserSchema.safeParse(editor).success).toBe(false)
  const local = {
    setups: [{ ...editor.setups[0], parse_method: 'deepdoc' }],
  }
  expect(parserSchema.safeParse(local).success).toBe(true)
  expect(serializeParserFormForDsl(local)).toMatchObject({
    pdf: { parse_method: 'deepdoc', pages: [[2, 2]] },
  })
})

it('retains selected original pages for Mistral OCR without credentials or provider hints', () => {
  const id = '5'.repeat(32)
  for (const method of ['mistral ocr', 'latest@instance@MISTRAL OCR', id]) {
    const pdf = {
      fileFormat: 'pdf',
      parse_method: method,
      pdfModel: { id, provider: 'Mistral OCR' },
      pages: [
        [1, 2],
        [4, 4],
      ],
      mistral_ocr_api_key: 'forbidden',
      somark_table_format: 'unused',
    }
    const saved = serializeParserFormForDsl(
      parserSchema.parse({ setups: [pdf] }),
    ) as Record<string, Record<string, unknown>>
    expect(saved.pdf).toMatchObject({ parse_method: method, pages: pdf.pages })
    expect(saved.pdf).not.toHaveProperty('pdfModel')
    expect(saved.pdf).not.toHaveProperty('somark_table_format')
    expect(JSON.stringify(saved)).not.toContain('forbidden')
  }
})
