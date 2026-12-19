import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AgentCanvasType } from '@/types/agent'
import { filterAllUpstreamNodeIds } from '../../hooks/use-build-options'
import {
  buildInitialDsl,
  deserializeDslToGraph,
  serializeGraphToDsl,
} from '../../operators'
import { exportDsl, importDsl } from '../dsl-bridge'
import { serializeJsonForDownload } from '@/lib/download'

const node = (id: string, label: string, type?: string, form = {}) => ({
  id,
  type,
  position: { x: 60, y: 100 },
  data: { label, name: id, form },
})

const edge = (source: string, target: string) => ({
  id: `${source}-${target}`,
  source,
  target,
  sourceHandle: 'start',
  targetHandle: 'end',
})

test('imports a legacy graph, then saves, opens and exports the same cyclic topology', () => {
  const nodes = [
    node('begin', 'Begin'),
    node('message', 'Message', 'messageNode', { content: ['保留内容'] }),
    node('sql', 'ExeSQL', 'toolNode', { password: 'fixture-only' }),
    node('loop', 'Iteration', 'group'),
  ]
  const edges = [
    edge('begin', 'message'),
    edge('message', 'sql'),
    edge('sql', 'message'),
  ]
  const { kind, dsl } = importDsl({
    nodes,
    edges,
    variables: { zero: { value: 0 } },
  })
  assert.equal(kind, AgentCanvasType.AGENT)
  assert.equal(
    dsl.graph?.nodes.find(({ id }) => id === 'loop')?.type,
    'iterationNode',
  )
  assert.deepEqual(dsl.components.message?.downstream, ['sql'])
  assert.deepEqual(dsl.components.sql?.downstream, ['message'])
  assert.deepEqual(filterAllUpstreamNodeIds(edges, ['message']), [
    'begin',
    'sql',
  ])
  assert.equal(dsl.variables?.zero?.value, 0)
  assert.equal(Object.hasOwn(dsl, 'nodes'), false)

  const graph = deserializeDslToGraph(dsl).graph
  graph.nodes[0]!.position = { x: 120, y: 150 }
  const saved = serializeGraphToDsl({ graph, baseDsl: dsl })
  const reopened = deserializeDslToGraph(saved).graph
  assert.deepEqual(reopened.nodes[0]?.position, { x: 120, y: 150 })
  assert.deepEqual(reopened.edges, saved.graph?.edges)

  const exported = exportDsl(saved)
  assert.equal(exported.components.sql?.obj.params.password, '')
  const json = serializeJsonForDownload(exported)
  assert.doesNotMatch(json, /fixture-only/)
  assert.match(json, /保留内容/)
  const importedAgain = importDsl(JSON.parse(json)).dsl
  assert.equal(serializeJsonForDownload(exportDsl(importedAgain)), json)
})

test('supports old collection envelopes and components-only canvases', () => {
  const seed = buildInitialDsl(AgentCanvasType.PIPELINE)
  const { kind, dsl } = importDsl({
    canvas_type: AgentCanvasType.PIPELINE,
    dsl: { components: seed.components, globals: { fixture: false } },
  })
  assert.equal(kind, AgentCanvasType.PIPELINE)
  assert.deepEqual(
    dsl.graph?.nodes.map(({ data }) => data.label),
    ['File', 'Parser'],
  )
  assert.deepEqual(dsl.components, seed.components)
  assert.equal(dsl.globals.fixture, false)
})

test('rejects layouts without a graph or executable components', () => {
  for (const payload of [
    null,
    {},
    { _layout: { nodes: [], edges: [] } },
    { graph: { nodes: [null], edges: [] } },
  ]) {
    assert.throws(() => importDsl(payload))
  }
})

test('opening and saving a legacy iteration keeps the executable child graph', () => {
  const params = {
    items_ref: 'begin@items',
    max_concurrency: 3,
    outputs: {
      answers: { type: 'Array<string>', ref: 'Message:child@content' },
    },
  }
  const child = 'Message:child'
  const loop = 'Iteration:loop'
  const { dsl } = importDsl({
    graph: {
      nodes: [
        node(loop, 'Iteration', 'group', { max_concurrency: 2 }),
        node(child, 'Message'),
      ],
      edges: [],
    },
    components: {
      [loop]: {
        obj: { component_name: 'Iteration', params },
        upstream: [],
        downstream: [],
      },
      [child]: {
        obj: { component_name: 'Message', params: {} },
        upstream: [],
        downstream: [],
        parent_id: loop,
      },
    },
  })
  const graph = deserializeDslToGraph(dsl).graph
  const saved = serializeGraphToDsl({ graph, baseDsl: dsl })
  const container = graph.nodes.find((n) => n.id === loop)
  assert.equal(container?.width, 500)
  assert.equal(container?.height, 250)
  assert.equal(saved.components[loop]?.obj.component_name, 'Iteration')
  assert.equal(saved.components[loop]?.obj.params.items_ref, params.items_ref)
  assert.equal(saved.components[loop]?.obj.params.max_concurrency, 2)
  assert.deepEqual(saved.components[loop]?.obj.params.outputs, params.outputs)
  assert.equal(saved.components[child]?.parent_id, loop)
  assert.equal(
    deserializeDslToGraph(saved).graph.nodes.find((n) => n.id === child)
      ?.parentId,
    loop,
  )
})

test('DeepL node and Agent tools use server credentials across import, save, and export', () => {
  const params = {
    auth_key: 'legacy-key',
    source_lang: 'EN',
    target_lang: 'PT-BR',
  }
  const tool = {
    component_name: 'DeepL',
    params,
    name: 'DeepL',
    id: 'DeepL:tool',
  }
  const legacy = {
    components: {
      translate: { obj: tool, upstream: [], downstream: [] },
      agent: {
        obj: { component_name: 'Agent', params: { tools: [tool] } },
        upstream: [],
        downstream: [],
      },
    },
    graph: {
      nodes: [
        node('translate', 'DeepL', 'ragNode', params),
        node('agent', 'Agent', 'ragNode', { tools: [tool] }),
      ],
      edges: [],
    },
  }
  const { dsl } = importDsl(legacy)
  assert.doesNotMatch(JSON.stringify(dsl), /auth_key|legacy-key/)
  const saved = serializeGraphToDsl({ graph: deserializeDslToGraph(dsl).graph })
  const translation = saved.components.translate!.obj.params
  assert.equal(translation.query, '{sys.query}')
  assert.equal(translation.target_lang, 'PT-BR')
  assert.deepEqual(translation.outputs, {
    formalized_content: { value: '', type: 'string' },
  })
  assert.deepEqual(saved.components.agent!.obj.params.tools, [
    { ...tool, params: { source_lang: 'EN', target_lang: 'PT-BR' } },
  ])
  assert.equal(params.auth_key, 'legacy-key')
  assert.doesNotMatch(
    JSON.stringify(
      exportDsl({
        ...saved,
        components: {
          ...saved.components,
          translate: legacy.components.translate,
        },
      }),
    ),
    /auth_key|legacy-key/,
  )
})
