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
