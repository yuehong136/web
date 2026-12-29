import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AgentCanvasCategory, AgentCanvasType } from '@/types/agent'
import { filterAllUpstreamNodeIds } from '../../hooks/use-build-options'
import {
  buildInitialDsl,
  deserializeDslToGraph,
  serializeGraphToDsl,
} from '../../operators'
import { privateCopy, readSnapshot } from '../../version-dialog/snapshot'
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
    schemaVersion: '1.0',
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

test('file chunks use uploaded references and retain parser settings and explicit model choices on reopen', () => {
  const { dsl, kind } = importDsl({
    nodes: [
      node('begin', 'Begin'),
      node('files', 'PipelineChunker', 'ragNode', {
        parser_id: 'laws',
        from_page: 0,
        to_page: 5,
        parser_config: { chunk_token_num: 300 },
      }),
      node('write', 'Agent', 'agentNode', { thinking: 'enabled' }),
      node('route', 'Categorize', 'categorizeNode', { thinking: 'disabled' }),
    ],
    edges: [
      edge('begin', 'files'),
      edge('files', 'write'),
      edge('write', 'route'),
    ],
  })
  assert.equal(kind, AgentCanvasType.AGENT)
  const saved = serializeGraphToDsl({ graph: deserializeDslToGraph(dsl).graph })
  const params = saved.components.files!.obj.params
  assert.deepEqual(params.inputs, ['{sys.file_refs}'])
  assert.equal(params.parser_id, 'laws')
  assert.deepEqual(params.parser_config, { chunk_token_num: 300 })
  assert.equal(params.from_page, 0)
  assert.equal(params.to_page, 5)
  assert.deepEqual(Object.keys(params.outputs as object), [
    'chunks',
    'chunks_full',
    'summary',
  ])
  assert.equal(saved.components.write!.obj.params.thinking, 'enabled')
  assert.equal(saved.components.route!.obj.params.thinking, 'disabled')
  const { dsl: empty } = importDsl({
    nodes: [
      node('files', 'PipelineChunker', 'ragNode', { inputs: [] }),
      node('write', 'Agent', 'agentNode', { thinking: 'default' }),
    ],
  })
  assert.deepEqual(empty.components.files!.obj.params.inputs, [])
  assert(!Object.hasOwn(empty.components.write!.obj.params, 'thinking'))
})

test('webhook opt-in applies only to anonymous authentication and is never copied', () => {
  for (const auth_type of ['none', 'basic', 'token', 'jwt']) {
    for (const allow_anonymous of [undefined, 'true', false, true]) {
      const { dsl } = importDsl({
        nodes: [
          node('begin', 'Begin', 'beginNode', {
            mode: 'Webhook',
            security: { auth_type, allow_anonymous },
          }),
        ],
      })
      const security = dsl.components.begin!.obj.params.security as Record<
        string,
        unknown
      >
      assert.equal(
        security.allow_anonymous,
        auth_type === 'none' && allow_anonymous === true ? true : undefined,
      )
      assert(
        !JSON.stringify(privateCopy(readSnapshot(dsl)!)).includes(
          'allow_anonymous',
        ),
      )
    }
  }
})

test('duplicate reads the latest owned DSL and submits only a new private unpublished asset', async (t) => {
  const { duplicateAgent } = await import('@/pages/agents/duplicate-agent')
  const source = {
    id: 'source',
    title: 'Agent',
    user_id: 'me',
    permission: 'team',
    release: true,
    avatar: 'icon',
    description: 'notes',
    canvas_type: 'workflow',
    canvas_category: 'agent_canvas',
    dsl: importDsl({
      nodes: [
        node('begin', 'Begin', 'beginNode', {
          mode: 'Webhook',
          security: {
            auth_type: 'none',
            allow_anonymous: true,
            jwt: { secret: 'private' },
          },
        }),
      ],
    }).dsl,
  }
  source.dsl.history.push('private history')
  let creates = 0
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/agents/source'))
      return Response.json({ code: 0, data: source })
    creates++
    assert.equal(init.method, 'POST')
    const body = JSON.parse(String(init.body))
    assert.deepEqual(body, {
      title: 'New',
      permission: 'me',
      canvas_type: 'workflow',
      canvas_category: 'agent_canvas',
      avatar: 'icon',
      description: 'notes',
      dsl: JSON.parse(JSON.stringify(privateCopy(readSnapshot(source.dsl)!))),
    })
    assert(!String(init.body).includes('private'))
    assert(!String(init.body).includes('allow_anonymous'))
    assert.deepEqual(body.dsl.history, [])
    return Response.json({
      code: 0,
      data: { ...body, id: 'copy', release: false },
    })
  })
  assert.equal(await duplicateAgent('source', 'New', 'me', () => 'me'), 'copy')
  await assert.rejects(duplicateAgent('source', 'New', 'me', () => 'other'))
  await assert.rejects(duplicateAgent('source', 'New', 'other', () => 'other'))
  assert.equal(creates, 1)
  assert.equal(source.dsl.components.begin!.obj.params.mode, 'Webhook')
})

test('copying an ingestion pipeline retains its file and parser nodes without runtime data', () => {
  const dsl = buildInitialDsl(AgentCanvasType.PIPELINE)
  dsl.messages = ['private message']
  const snapshot = readSnapshot(dsl)!
  assert.throws(() => privateCopy(snapshot))
  const copied = privateCopy(snapshot, AgentCanvasCategory.INGESTION)
  assert.deepEqual(copied.messages, [])
  assert.equal(copied.components.File!.obj.component_name, 'File')
  assert.equal(
    copied.components['Parser:initial']!.obj.component_name,
    'Parser',
  )
})

test('Querit secrets are scoped to the original canvas across graph, component and tool aliases', () => {
  const settings = {
    query: '{sys.query}',
    site_include: ['docs.example.org'],
    count: 3,
    api_key: 'private-node-key',
  }
  const tools = ['QueritSearch', 'querit_search', 'querit', 'queritsearch'].map(
    (component_name, i) => ({
      component_name,
      id: component_name + i,
      name: component_name,
      params: { ...settings, api_key: 'private-tool-key-' + i },
    }),
  )
  const { dsl } = importDsl({
    nodes: [
      node('begin', 'Begin', 'beginNode'),
      node('QueritSearch:q', 'QueritSearch', 'ragNode', settings),
      node('Agent:a', 'Agent', 'agentNode', { tools }),
    ],
    edges: [edge('begin', 'QueritSearch:q'), edge('QueritSearch:q', 'Agent:a')],
  })
  const original = JSON.stringify(dsl)
  assert.match(original, /private-node-key/)
  assert.match(original, /private-tool-key-3/)
  for (const clean of [exportDsl(dsl), privateCopy(readSnapshot(dsl)!)]) {
    const text = serializeJsonForDownload(clean)
    assert.doesNotMatch(text, /private-(node|tool)-key/)
    assert.match(text, /docs.example.org/)
    assert.match(text, /\{sys\.query\}/)
    assert.match(text, /queritsearch/)
    assert.equal(JSON.stringify(dsl), original)
  }
})

test('refuses ambiguous, mismatched and damaged local files before creating an agent', () => {
  const dsl = buildInitialDsl(AgentCanvasType.AGENT)
  for (const file of [
    { schemaVersion: '2.0', dsl },
    { dsl },
    { dsl, schemaVersion: '1.0', graph: dsl.graph },
    { dsl: { ...dsl, nodes: [] }, schemaVersion: '1.0' },
    { nodes: dsl.graph!.nodes, components: dsl.components },
    { graph: dsl.graph, edges: [] },
    { nodes: [] },
    { nodes: [node('begin', 'Begin'), node('file', 'File')] },
    { nodes: [node('same', 'Begin'), node('same', 'Message')] },
    { nodes: [node('begin', 'Begin')], edges: [edge('begin', 'other')] },
    { schemaVersion: '1.0', dsl, canvas_category: 'dataflow_canvas' },
    { ...dsl, components: [] },
    { ...dsl, components: { bad: {} } },
    { ...dsl, components: { other: Object.values(dsl.components)[0] } },
    {
      ...dsl,
      components: {
        begin: {
          obj: { component_name: 'Message', params: {} },
          upstream: [],
          downstream: [],
        },
      },
    },
  ])
    assert.throws(() => importDsl(file))
  const pipeline = buildInitialDsl(AgentCanvasType.PIPELINE)
  assert.equal(importDsl(exportDsl(pipeline)).kind, AgentCanvasType.PIPELINE)
})

test('preserves executable edges and declarations while keeping values, traces and uploads out of exports', () => {
  const { dsl } = importDsl({
    nodes: [
      node('begin', 'Begin', 'beginNode', {
        inputs: {
          password: {
            type: 'password',
            required: true,
            default: 'input-value',
          },
        },
      }),
      node('message', 'Message', 'messageNode', {
        content: ['Public message'],
      }),
    ],
    edges: [edge('begin', 'message')],
  })
  Object.assign(dsl, {
    globals: { 'sys.query': 'private-query', destination: 'private-global' },
    variables: {
      destination: {
        type: 'string',
        name: 'Destination',
        required: true,
        value: 'private-value',
      },
      'sys.private': { name: 'hidden' },
    },
    history: ['private-history'],
    answer: ['private-answer'],
  })
  Object.assign(dsl.graph!.nodes[1]!.data, { trace: 'private-trace' })
  Object.assign(dsl.graph!.nodes[1]!.data.form as object, {
    uploads: ['private-upload'],
    headers: { authorization: 'private-header' },
  })
  const before = JSON.stringify(dsl)
  const content = exportDsl(dsl)
  const copy = JSON.parse(serializeJsonForDownload(content))
  assert.equal(JSON.stringify(dsl), before)
  assert.doesNotMatch(
    JSON.stringify(content),
    /private-|sys\.private|input-value/,
  )
  assert.deepEqual(copy.globals, {})
  assert.deepEqual(copy.variables, {
    destination: { type: 'string', name: 'Destination', required: true },
  })
  assert.deepEqual(copy.components.begin.downstream, ['message'])
  assert.deepEqual(copy.components.message.upstream, ['begin'])
  assert.deepEqual(copy.components.message.obj.params.content, [
    'Public message',
  ])
  const imported = importDsl(copy)
  assert.deepEqual(imported.dsl.graph?.edges, copy.graph.edges)
  assert.deepEqual(imported.dsl.components, copy.components)
})

test('reopens the originally downloaded splitter IDs without retaining competing executable links', () => {
  const graph = {
    nodes: [
      node('begin', 'Begin'),
      node('Splitter:one', 'Splitter', 'splitterNode'),
    ],
    edges: [edge('begin', 'Splitter:one')],
  }
  const file = {
    schemaVersion: '1.0',
    canvas_category: AgentCanvasCategory.AGENT,
    dsl: {
      graph,
      components: {
        begin: {
          obj: { component_name: 'Begin', params: {} },
          upstream: [],
          downstream: ['Splitter:one'],
        },
        'Splitter:one': {
          obj: { component_name: 'Splitter', params: { chunk_token_num: 128 } },
          upstream: ['begin'],
          downstream: [],
        },
      },
    },
  }
  const { kind, dsl } = importDsl(file)
  assert.equal(kind, AgentCanvasType.AGENT)
  assert.equal(
    dsl.components['TokenChunker:one']?.obj.component_name,
    'TokenChunker',
  )
  assert.deepEqual(dsl.components.begin?.downstream, ['TokenChunker:one'])
  assert.equal(dsl.graph?.edges[0]?.target, 'TokenChunker:one')
  file.dsl.components.begin.downstream = []
  assert.throws(() => importDsl(file), /links/)
})

test('round-trips explicitly empty files without accepting missing or conflicting payloads', () => {
  const graph = { nodes: [], edges: [] }
  const { dsl } = importDsl({ graph })
  assert.deepEqual(dsl.graph, graph)
  assert.deepEqual(dsl.components, {})
  assert.deepEqual(importDsl(exportDsl(dsl)).dsl.graph, graph)
  assert.deepEqual(
    importDsl({ schemaVersion: '1.0', dsl: { graph, components: {} } }).dsl
      .graph,
    graph,
  )
  assert.equal(readSnapshot(dsl), null)
  for (const bad of [
    { graph: { nodes: [] } },
    { graph: { edges: [] } },
    { graph, components: [] },
    { graph, components: buildInitialDsl(AgentCanvasType.AGENT).components },
    { graph, globals: [] },
    { graph, variables: [{ name: 'unknown' }] },
    { graph: { nodes: [], edges: [edge('begin', 'missing')] } },
  ])
    assert.throws(() => importDsl(bad))
})
