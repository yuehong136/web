import assert from 'node:assert/strict'
import test from 'node:test'
import { Operator } from '../../constant'
import {
  databaseConnectionPayload,
  exeSqlSchema,
} from '../../form/exesql/connection'
import { importDsl } from '../../utils/dsl-bridge'
import { buildDslOperatorParams } from '../defaults'
import {
  buildGraphNode,
  deserializeDslToGraph,
  serializeGraphToDsl,
} from '../serializers'

void test('only the execution copy drops unsupported page and watermark options', () => {
  const defaults = {
    content: '',
    add_page_numbers: true,
    add_timestamp: false,
    watermark_text: 'Internal',
    include_download_info_in_content: true,
  }
  const node = buildGraphNode(Operator.DocGenerator, {
    id: 'DocGenerator:report',
    form: defaults,
  })
  for (const format of ['txt', 'markdown', 'html', 'pdf', 'docx']) {
    const graph = {
      nodes: [
        {
          ...node,
          data: {
            ...node.data,
            form: { ...defaults, output_format: format },
          },
        },
      ],
      edges: [],
    }
    const dsl = serializeGraphToDsl({ graph })
    const component = dsl.components[node.id]
    assert.ok(component)
    const params = component.obj.params
    assert.equal(params.add_page_numbers, ['pdf', 'docx'].includes(format))
    assert.equal(
      params.watermark_text,
      ['txt', 'markdown'].includes(format) ? '' : 'Internal',
    )
    assert.equal(params.content, '')
    assert.equal(params.add_timestamp, false)
    assert.equal(params.include_download_info_in_content, true)
    assert.ok(graph.nodes[0])
    assert.equal(graph.nodes[0].data.form.watermark_text, 'Internal')
    assert.equal(graph.nodes[0].data.form.add_page_numbers, true)
    const restored = deserializeDslToGraph(dsl).graph.nodes[0]
    assert.ok(restored)
    const restoredForm = restored.data.form
    assert.ok(
      restoredForm &&
        typeof restoredForm === 'object' &&
        'add_page_numbers' in restoredForm &&
        'watermark_text' in restoredForm,
    )
    assert.equal(restoredForm.add_page_numbers, true)
    assert.equal(restoredForm.watermark_text, 'Internal')
    assert.deepEqual(
      buildDslOperatorParams(Operator.DocGenerator, params),
      params,
    )
  }
})

void test('both generator aliases retain their ids and download references when imported together', () => {
  const docs = ['DocsGenerator', 'DocGenerator']
  const ids = docs.map((name) => name + ':report')
  const { dsl } = importDsl({
    nodes: [
      ...docs.map((name, index) => ({
        id: ids[index],
        position: { x: index * 120, y: 0 },
        data: { label: name, name, form: { output_format: 'txt' } },
      })),
      {
        id: 'Message:out',
        position: { x: 0, y: 100 },
        data: {
          label: 'Message',
          name: 'Message',
          form: { content: ids.map((id) => '{' + id + '@download}') },
        },
      },
    ],
    edges: ids.map((id) => ({
      id: id + '-end',
      source: id,
      target: 'Message:out',
    })),
  })
  for (const id of ids) {
    assert.equal(dsl.components[id]?.obj.component_name, Operator.DocGenerator)
    assert.deepEqual(dsl.components[id]?.downstream, ['Message:out'])
  }
  assert.deepEqual(
    dsl.components['Message:out']?.obj.params.content,
    ids.map((id) => '{' + id + '@download}'),
  )
})

void test('ExeSQL keeps templates, applies the default query and limits connection probes to the API contract', () => {
  const connection = {
    db_type: 'postgres',
    database: 'demo',
    username: 'reader',
    host: 'db.example.org',
    port: 5432,
    password: 'fixture',
  }
  for (const sql of [
    '',
    '  ',
    '{Agent:writer@content}',
    "SELECT '{{ begin@value }};x'",
  ]) {
    const form = { sql, ...connection, max_records: 32 }
    const params = buildDslOperatorParams(Operator.ExeSQL, form)
    assert.equal(params.sql, sql.trim() ? sql : '{sys.query}')
    assert.equal(params.max_records, 32)
    assert.deepEqual(Object.keys(params.outputs as object).sort(), [
      'formalized_content',
      'json',
    ])
    assert.deepEqual(
      databaseConnectionPayload(exeSqlSchema.parse(params)),
      connection,
    )
    assert.equal(form.sql, sql)
  }
  const defaults = buildDslOperatorParams(Operator.ExeSQL)
  assert.equal(defaults.sql, '{sys.query}')
  assert.equal(defaults.max_records, 1024)
  assert.equal(defaults.port, 3306)
  assert.equal(defaults.db_type, 'mysql')
  for (const invalid of [
    { port: 65536 },
    { port: 0 },
    { max_records: 1.5 },
    { max_records: 10001 },
    { password: '' },
  ]) {
    assert.equal(
      exeSqlSchema.safeParse({ ...defaults, ...connection, ...invalid })
        .success,
      false,
    )
  }
  const trino = exeSqlSchema.parse({
    ...defaults,
    ...connection,
    db_type: 'trino',
    password: undefined,
  })
  assert.equal(databaseConnectionPayload(trino).password, '')
})

void test('Agent default thinking is removed once while selected modes and nested tool settings survive', () => {
  const form = {
    thinking: 'default',
    tools: [
      {
        component_name: Operator.KeenableSearch,
        params: {
          top_n: 2,
          mode: 'pro',
          site: 'example.org',
          use_server_key: false,
        },
      },
    ],
  }
  const params = buildDslOperatorParams(Operator.Agent, form)
  assert.equal(Object.hasOwn(params, 'thinking'), false)
  assert.equal(form.thinking, 'default')
  assert.deepEqual(params.tools, form.tools)
  assert.deepEqual(buildDslOperatorParams(Operator.Agent, params), params)
  assert.equal(
    buildDslOperatorParams(Operator.Agent, { ...form, thinking: 'disabled' })
      .thinking,
    'disabled',
  )
})
