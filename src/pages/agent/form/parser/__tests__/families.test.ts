import assert from 'node:assert/strict'
import test from 'node:test'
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
