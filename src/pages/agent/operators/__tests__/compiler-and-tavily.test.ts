import assert from 'node:assert/strict'
import test from 'node:test'
import { AgentCanvasType } from '@/types/agent'
import { initialTavilyValues, Operator } from '../../constant'
import {
  compilerCanSave,
  compilerConfigured,
  compilerSelection,
  pipelineGroups,
  selectCompiler,
  initialCompilerValues,
} from '../../constant/compiler'
import { exportDsl, importDsl } from '../../utils/dsl-bridge'
import {
  buildGraphNode,
  serializeGraphToDsl,
  deserializeDslToGraph,
} from '../serializers'

void test('Compiler accepts tree-only or mixed file groups and requires non-blank references', () => {
  const tree = { id: 't', kind: 'tree', config: {} }
  const set = { id: 's', kind: 'set', config: {} }
  const file = {
    id: 'one',
    name: 'Group',
    scope: 'file' as const,
    templates: [tree, set],
  }
  const treeOnly = { ...file, id: 'tree-index', templates: [tree] }
  assert.deepEqual(
    pipelineGroups([
      file,
      { ...file, scope: 'dataset' },
      treeOnly,
      { ...file, templates: [{ ...tree, kind: 'wiki' }] },
      { ...file, templates: [{ ...tree, kind: 'empty' }] },
      { ...file, templates: [] },
    ]),
    [file, treeOnly],
  )
  const form = {
    llm_id: 'a'.repeat(32),
    compilation_template_group_id: 'one',
  }
  for (const invalid of [
    undefined,
    {},
    { ...form, llm_id: ' ' },
    { compilation_template_group_ids: ['one'] },
    { compilation_template_group_id: ['one'] },
    { compilation_template_id: null },
    { builtin_compiler_id: ' ' },
    { ...form, variant: 'tree' },
    { ...form, compilation_template_id: 'other' },
    { ...form, builtin_compiler_id: 'tree' },
    { ...form, llm_id: 42 },
    { ...form, llm_id: null },
    { ...form, compilation_template_group_ids: 'one' },
    { ...form, compilation_template_group_ids: [] },
    { ...form, compilation_template_group_ids: ['one', ' '] },
  ])
    assert.equal(compilerConfigured(invalid), false)
  for (const optional of [
    { compilation_template_group_id: 'one' },
    { compilation_template_id: 'only' },
    { builtin_compiler_id: 'tree' },
    { ...form, llm_id: '' },
  ]) {
    assert.ok(compilerConfigured(optional))
    const node = buildGraphNode(Operator.Compiler, {
      id: 'Compiler:empty',
      form: optional,
    })
    const graph = serializeGraphToDsl({ graph: { nodes: [node], edges: [] } })
    const restored = importDsl(exportDsl(graph)).dsl.components[node.id]!.obj
      .params
    assert.ok(compilerConfigured(restored))
    assert.deepEqual(compilerSelection(restored), compilerSelection(optional))
    assert.ok(compilerCanSave(graph, true))
    assert.ok(!('compilation_template_group_ids' in restored))
    assert.ok(!restored.llm_id)
  }
  const compiler = buildGraphNode(Operator.Compiler, { id: 'Compiler:1', form })
  const dsl = serializeGraphToDsl({ graph: { nodes: [compiler], edges: [] } })
  const { kind, dsl: restored } = importDsl(exportDsl(dsl))
  assert.equal(kind, AgentCanvasType.PIPELINE)
  const params = restored.components[compiler.id]!.obj.params
  assert.ok(compilerConfigured(params))
  assert.equal(params.compilation_template_group_id, 'one')
  assert.equal(params.llm_id, form.llm_id)
  assert.deepEqual(params.outputs, {
    chunks: { type: 'Array<Object>', value: [] },
  })
  const { graph } = deserializeDslToGraph(restored)
  assert.deepEqual(graph.nodes[0]?.data.form, params)
})

void test('Compiler blocks invalid autosave and only writes an explicit replacement', () => {
  const node = buildGraphNode(Operator.Compiler, {
    id: 'Compiler:legacy',
    form: { compilation_template_group_ids: ['a', 'b'] },
  })
  const dsl = serializeGraphToDsl({ graph: { nodes: [node], edges: [] } })
  assert.equal(compilerCanSave(dsl), false)
  const params = dsl.components[node.id]!.obj
  params.params = selectCompiler(
    { ...initialCompilerValues, ...params.params },
    { field: 'builtin_compiler_id', id: 'knowledge_graph' },
  )
  assert.ok(compilerCanSave(dsl, true))
  assert.ok(!('compilation_template_group_ids' in params.params))
  params.params = { ...initialCompilerValues }
  assert.equal(compilerCanSave(dsl), true)
  assert.equal(compilerCanSave(dsl, true), false)
})

test('Tavily search disables raw pages and images and preserves the answer choice', () => {
  assert.equal(initialTavilyValues.include_raw_content, false)
  assert.equal(initialTavilyValues.include_images, false)
  for (const include_answer of [true, false]) {
    const node = buildGraphNode(Operator.TavilySearch, {
      id: 'TavilySearch:flags',
      form: { ...initialTavilyValues, include_answer },
    })
    const saved = serializeGraphToDsl({ graph: { nodes: [node], edges: [] } })
    const params = saved.components[node.id]!.obj.params
    assert.equal(params.include_answer, include_answer)
    assert.equal(params.include_images, false)
    assert.equal(params.include_raw_content, false)
  }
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

test('web search graphs preserve provider-specific inputs but never export keys', () => {
  const nodes = [
    buildGraphNode(Operator.Google, {
      id: 'Google:1',
      form: {
        api_key: 'test-google-secret',
        country: 'ca',
        language: 'fr',
        start: 3,
        num: 8,
      },
    }),
    buildGraphNode(Operator.DuckDuckGo, { id: 'DuckDuckGo:2' }),
    buildGraphNode(Operator.GoogleScholar, {
      id: 'GoogleScholar:3',
      form: {
        year_low: 2001,
        year_high: 2023,
        patents: false,
        sort_by: 'date',
      },
    }),
  ]
  const dsl = serializeGraphToDsl({ graph: { nodes, edges: [] } })
  assert.equal(
    dsl.components['Google:1']!.obj.params.api_key,
    'test-google-secret',
  )
  const safe = exportDsl(dsl)
  assert.equal(JSON.stringify(safe).includes('test-google-secret'), false)
  const components = importDsl(safe).dsl.components
  for (const [id, expected] of Object.entries({
    'Google:1': {
      q: 'sys.query',
      country: 'ca',
      language: 'fr',
      start: 3,
      num: 8,
    },
    'DuckDuckGo:2': { query: 'sys.query', channel: 'text', top_n: 10 },
    'GoogleScholar:3': {
      query: 'sys.query',
      top_n: 12,
      year_low: 2001,
      year_high: 2023,
      patents: false,
      sort_by: 'date',
    },
  })) {
    const params = components[id]!.obj.params
    for (const [key, value] of Object.entries(expected))
      assert.equal(params[key], value, id + '.' + key)
    assert.deepEqual(Object.keys(params.outputs as object).sort(), [
      'formalized_content',
      'json',
    ])
  }
})

void test('Wikipedia and PubMed expose JSON to downstream nodes and omit unconfigured PubMed email', () => {
  const nodes = [
    buildGraphNode(Operator.Wikipedia, { id: 'Wikipedia:1' }),
    buildGraphNode(Operator.PubMed, { id: 'PubMed:2', form: { email: '   ' } }),
    buildGraphNode(Operator.Agent, {
      id: 'Agent:3',
      form: {
        tools: [
          {
            id: 'PubMed:first',
            component_name: Operator.PubMed,
            params: { top_n: 8, email: '' },
          },
          {
            id: 'PubMed:second',
            component_name: Operator.PubMed,
            params: { top_n: 3, email: 'user@example.com' },
          },
        ],
      },
    }),
  ]
  const dsl = serializeGraphToDsl({ graph: { nodes, edges: [] } })
  const outputs = {
    formalized_content: { type: 'string', value: '' },
    json: { type: 'Array<Object>', value: [] },
  }
  assert.deepEqual(dsl.components['Wikipedia:1']?.obj.params, {
    top_n: 10,
    query: 'sys.query',
    language: 'en',
    outputs,
  })
  assert.deepEqual(dsl.components['PubMed:2']?.obj.params, {
    top_n: 12,
    query: 'sys.query',
    outputs,
  })
  assert.deepEqual(dsl.components['Agent:3']?.obj.params.tools, [
    {
      id: 'PubMed:first',
      component_name: Operator.PubMed,
      params: { top_n: 8 },
    },
    {
      id: 'PubMed:second',
      component_name: Operator.PubMed,
      params: { top_n: 3, email: 'user@example.com' },
    },
  ])
  const restored = deserializeDslToGraph(dsl)
  assert.deepEqual(
    serializeGraphToDsl({ graph: restored.graph }).components,
    dsl.components,
  )
})

void test('older Wikipedia Bokmål selections use the runtime language code in both forms', () => {
  const nodes = [
    buildGraphNode(Operator.Wikipedia, {
      id: 'Wiki',
      form: { language: 'no' },
    }),
    buildGraphNode(Operator.Agent, {
      id: 'Nested',
      form: {
        tools: [
          {
            component_name: Operator.Wikipedia,
            params: { language: 'no', top_n: 3 },
          },
        ],
      },
    }),
  ]
  const { components } = serializeGraphToDsl({ graph: { nodes, edges: [] } })
  assert.equal(components.Wiki?.obj.params.language, 'nb')
  assert.deepEqual(components.Nested?.obj.params.tools, [
    {
      component_name: Operator.Wikipedia,
      params: { language: 'nb', top_n: 3 },
    },
  ])
})

void test('structured search defaults and weather secrets survive execution but stay out of exports', () => {
  const nodes = [Operator.ArXiv, Operator.GitHub, Operator.SearXNG].map(
    (label) => buildGraphNode(label, { id: label }),
  )
  const weather = { web_apikey: 'controlled-weather-value', type: 'airquality' }
  nodes.push(
    buildGraphNode(Operator.QWeather, { id: 'QWeather:1', form: weather }),
    buildGraphNode(Operator.Agent, {
      id: 'Agent:1',
      form: { tools: [{ component_name: Operator.QWeather, params: weather }] },
    }),
  )
  const dsl = serializeGraphToDsl({ graph: { nodes, edges: [] } })
  const search = [Operator.ArXiv, Operator.GitHub, Operator.SearXNG].map(
    (id) => dsl.components[id]?.obj.params,
  )
  assert.deepEqual(
    search.map((p) => p?.top_n),
    [12, 10, 10],
  )
  assert.equal(search[0]?.sort_by, 'submittedDate')
  for (const p of search)
    assert.deepEqual(p?.outputs, {
      formalized_content: { type: 'string', value: '' },
      json: { type: 'Array<Object>', value: [] },
    })
  assert.equal(
    dsl.components['QWeather:1']?.obj.params?.web_apikey,
    weather.web_apikey,
  )
  assert.ok(!JSON.stringify(exportDsl(dsl)).includes(weather.web_apikey))
  assert.deepEqual(dsl.components['Agent:1']?.obj.params?.tools, [
    { component_name: Operator.QWeather, params: weather },
  ])
})
