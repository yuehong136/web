import assert from 'node:assert/strict'
import test from 'node:test'
import { AgentCanvasType } from '@/types/agent'
import { Operator } from '../../constant'
import { compilerConfigured, pipelineGroups } from '../../constant/compiler'
import { exportDsl, importDsl } from '../../utils/dsl-bridge'
import {
  buildGraphNode,
  serializeGraphToDsl,
  deserializeDslToGraph,
} from '../serializers'

test('Compiler filters by file scope, keeps mixed groups and requires non-blank references', () => {
  const tree = { id: 't', kind: 'tree', config: {} }
  const set = { id: 's', kind: 'set', config: {} }
  const file = {
    id: 'one',
    name: 'Group',
    scope: 'file' as const,
    templates: [tree, set],
  }
  assert.deepEqual(
    pipelineGroups([
      file,
      { ...file, scope: 'dataset' },
      { ...file, templates: [tree] },
      { ...file, templates: [] },
    ]),
    [file],
  )
  const form = {
    llm_id: 'a'.repeat(32),
    compilation_template_group_ids: ['one', 'two'],
  }
  for (const invalid of [
    undefined,
    {},
    { ...form, llm_id: ' ' },
    { ...form, compilation_template_group_ids: 'one' },
    { ...form, compilation_template_group_ids: [] },
    { ...form, compilation_template_group_ids: ['one', ' '] },
  ])
    assert.equal(compilerConfigured(invalid), false)
  const compiler = buildGraphNode(Operator.Compiler, { id: 'Compiler:1', form })
  const dsl = serializeGraphToDsl({ graph: { nodes: [compiler], edges: [] } })
  const { kind, dsl: restored } = importDsl(exportDsl(dsl))
  assert.equal(kind, AgentCanvasType.PIPELINE)
  const params = restored.components[compiler.id]!.obj.params
  assert.ok(compilerConfigured(params))
  assert.deepEqual(params.compilation_template_group_ids, ['one', 'two'])
  assert.equal(params.llm_id, form.llm_id)
  assert.deepEqual(params.outputs, {
    chunks: { type: 'Array<Object>', value: [] },
  })
  const { graph } = deserializeDslToGraph(restored)
  assert.deepEqual(graph.nodes[0]?.data.form, params)
})

test('Tavily inputs survive a graph round trip, while JSON export drops credentials', () => {
  const key = 'test-credential'
  const urls = ['https://example.com', 'https://example.org']
  const search = buildGraphNode(Operator.TavilySearch, {
    id: 'TavilySearch:1',
    form: { query: 'sys.query', api_key: key },
  })
  const extract = buildGraphNode(Operator.TavilyExtract, {
    id: 'TavilyExtract:2',
    form: { urls, api_key: key },
  })
  const dsl = serializeGraphToDsl({
    graph: { nodes: [search, extract], edges: [] },
  })
  assert.equal(dsl.components[extract.id]!.obj.params.api_key, key)
  const safe = exportDsl(dsl)
  assert.equal(JSON.stringify(safe).includes(key), false)
  const restored = importDsl(safe).dsl
  assert.deepEqual(restored.components[extract.id]!.obj.params.urls, urls)
  assert.equal(restored.components[search.id]!.obj.params.query, 'sys.query')
})
