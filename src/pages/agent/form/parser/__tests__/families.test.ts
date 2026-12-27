import { isPdfOcrProvider } from '../ocr-model'
import assert from 'node:assert/strict'
import test from 'node:test'
import { parserSchema } from '../schema'
import { Operator } from '../../../constant'
import {
  buildGraphNode,
  serializeGraphToDsl,
  deserializeDslToGraph,
} from '../../../operators/serializers'
import {
  normalizeParserFormForStore,
  serializeParserFormForDsl,
} from '../families'

test('direct families shadow saved setups without adding cards or erasing spreadsheet column roles', () => {
  const input = {
    setups: {
      pdf: { parse_method: 'legacy', lang: 'English' },
      doc: { output_format: 'json' },
    },
    pdf: { parse_method: 'plain text', remove_toc: false },
    spreadsheet: {
      column_roles: { total: 'metadata', body: 'text' },
      column_mode: 'manual',
      column_names: ['body', 'total'],
    },
    epub: { suffix: ['epub'] },
  }
  const before = structuredClone(input)
  const stored = normalizeParserFormForStore(input)
  assert.deepEqual(
    stored.setups.map((item) => item.fileFormat),
    ['pdf', 'spreadsheet', 'doc'],
  )
  const saved = serializeParserFormForDsl(stored) as Record<
    string,
    Record<string, unknown>
  >
  assert.equal(saved.pdf!.parse_method, 'plain text')
  assert.notEqual(saved.pdf!.lang, 'English')
  assert.equal(saved.pdf!.remove_toc, false)
  assert.deepEqual(
    saved.spreadsheet!.column_roles,
    input.spreadsheet.column_roles,
  )
  assert.deepEqual(saved.epub, input.epub)
  assert.ok(!('setups' in saved))
  assert.deepEqual(input, before)
})
test('pipeline serialization preserves selected families, language and disabled extractors across a reopen', () => {
  const nodes = [
    buildGraphNode(Operator.Parser, {
      id: 'Parser:read',
      form: {
        pdf: {
          parse_method: 'deepdoc',
          suffix: ['pdf'],
          enable_multi_column: true,
        },
      },
    }),
    buildGraphNode(Operator.QAChunker, {
      id: 'QAChunker:pairs',
      form: { lang: 'Chinese' },
    }),
    buildGraphNode(Operator.Extractor, {
      id: 'Extractor:auto',
      form: { auto_keywords: 0, auto_questions: 0 },
    }),
  ]
  const dsl = serializeGraphToDsl({ graph: { nodes, edges: [] } })
  const reload = deserializeDslToGraph(JSON.parse(JSON.stringify(dsl)))
  for (const saved of [dsl, serializeGraphToDsl(reload)]) {
    const params = saved.components['Parser:read']!.obj.params
    assert.deepEqual(Object.keys(params).sort(), ['outputs', 'pdf'])
    assert.equal(
      (params.pdf as Record<string, unknown>).enable_multi_column,
      true,
    )
    assert.equal(
      saved.components['QAChunker:pairs']!.obj.params.lang,
      'Chinese',
    )
    assert.equal(saved.components['Extractor:auto']!.obj.params.field_name, '')
  }
})

test('the parser form preserves document-specific OCR options only for the selected provider', () => {
  for (const [provider, options] of Object.entries({
    MinerU: {
      mineru_backend: 'vlm-http-client',
      mineru_parse_method: 'ocr',
      mineru_timeout_seconds: 23,
      mineru_formula_enable: false,
      mineru_table_enable: true,
      mineru_lang: 'Japanese',
    },
    PaddleOCR: {
      paddleocr_algorithm: 'PP-StructureV3',
      paddleocr_parse_method: 'raw',
    },
    OpenDataLoader: {
      hybrid: 'local',
      image_output: 'embed',
      sanitize: false,
      opendataloader_timeout: 12,
    },
    SoMark: {
      somark_formula_format: 'mathml',
      somark_keep_header_footer: false,
      somark_enable_title_level_recognition: true,
    },
  })) {
    for (const method of [
      provider.toLowerCase(),
      `reader@instance@${provider}`,
    ]) {
      const source = {
        pdf: {
          parse_method: method,
          ...options,
          api_key: 'discard',
          base_url: 'discard',
        },
      }
      const saved = serializeParserFormForDsl(
        parserSchema.parse(normalizeParserFormForStore(source)),
      ) as Record<string, Record<string, unknown>>
      for (const [key, value] of Object.entries(options))
        assert.equal(saved.pdf![key], value, method + ' ' + key)
      assert.equal(saved.pdf!.api_key, undefined)
      assert.equal(saved.pdf!.base_url, undefined)
      const changed = serializeParserFormForDsl({
        pdf: { ...saved.pdf, parse_method: 'deepdoc' },
      }) as Record<string, Record<string, unknown>>
      for (const key of Object.keys(options))
        assert.equal(changed.pdf![key], undefined)
    }
  }
  const direct = serializeParserFormForDsl({
    pdf: { parse_method: 'mineru', lang: 'Chinese' },
  }) as Record<string, Record<string, unknown>>
  assert.equal(direct.pdf!.lang, 'Chinese')
})

test('spreadsheet defaults include TSV but a saved suffix selection stays restricted', () => {
  const source = (input: Record<string, unknown>) =>
    (
      serializeParserFormForDsl({ spreadsheet: input }) as Record<
        string,
        Record<string, unknown>
      >
    ).spreadsheet!.suffix
  assert.ok((source({}) as string[]).includes('tsv'))
  assert.deepEqual(source({ suffix: ['xlsx'] }), ['xlsx'])
})

test('the parser schema checks provider option types and positive timeouts', () => {
  for (const invalid of [
    { mineru_timeout_seconds: 0 },
    { opendataloader_timeout: -1 },
    { somark_keep_header_footer: 'false' },
    { paddleocr_algorithm: true },
  ]) {
    const result = parserSchema.safeParse({ setups: [invalid] })
    assert.equal(result.success, false)
    assert.deepEqual(result.error.issues[0]!.path, [
      'setups',
      0,
      Object.keys(invalid)[0],
    ])
  }
})

test('registered PDF IDs survive closed-card saves, even with a residual MinerU layout', () => {
  const id = 'd'.repeat(32)
  const stored = normalizeParserFormForStore({
    pdf: {
      parse_method: id,
      layout_recognizer: 'old@MinerU',
      paddleocr_algorithm: 'PP-StructureV3',
      paddleocr_base_url: 'do not copy',
      paddleocr_api_key: 'do not copy',
      remove_toc: false,
    },
  })
  const saved = serializeParserFormForDsl(parserSchema.parse(stored)) as Record<
    string,
    Record<string, unknown>
  >
  assert.equal(saved.pdf?.parse_method, id)
  assert.equal(saved.pdf?.paddleocr_algorithm, 'PP-StructureV3')
  assert.equal(saved.pdf?.mineru_parse_method, undefined)
  assert.equal(saved.pdf?.remove_toc, false)
  assert(!JSON.stringify(saved).includes('do not copy'))
})

test('audio defaults to JSON, honors stored formats and keeps OCR providers distinct', () => {
  assert.ok(isPdfOcrProvider('Mistral OCR'))
  assert.equal(isPdfOcrProvider('Mistral'), false)
  for (const format of ['text', 'json']) {
    const persisted = serializeParserFormForDsl({
      audio: { output_format: format },
    }) as Record<string, Record<string, unknown>>
    assert.equal(persisted.audio?.output_format, format)
  }
  assert.equal(
    (
      serializeParserFormForDsl({ audio: {} }) as Record<
        string,
        Record<string, unknown>
      >
    ).audio?.output_format,
    'json',
  )
})

test('slides retain TCADP output preferences through save and reopen', () => {
  const raw = {
    slides: {
      parse_method: 'tcadp parser',
      suffix: ['ppt', 'pptx'],
      output_format: 'json',
      table_result_type: '2',
      markdown_image_response_type: '2',
    },
  }
  const reopened = normalizeParserFormForStore(
    serializeParserFormForDsl(normalizeParserFormForStore(raw)),
  )
  const saved = serializeParserFormForDsl(reopened) as Record<
    string,
    Record<string, unknown>
  >
  assert.ok(saved.slides)
  for (const [key, value] of Object.entries(raw.slides))
    assert.deepEqual(saved.slides[key], value)
})
