import assert from 'node:assert/strict'
import test from 'node:test'
import { agentGroups } from '../../canvas/node-picker/catalogue'
import { Operator } from '../../constant'
import { getOperatorDefaultForm } from '../defaults'
import { agentOperatorRegistry } from '../registry'
import {
  buildGraphNode,
  deserializeDslToGraph,
  serializeGraphToDsl,
} from '../serializers'

test('Querit is available as a search node with independent settings and JSON output', () => {
  const operator = Operator.QueritSearch
  assert.equal(operator, 'QueritSearch')
  assert.ok(agentGroups().some((group) => group.operators.includes(operator)))
  assert.equal(agentOperatorRegistry[operator].consumesBeginInputs, true)
  const first = getOperatorDefaultForm(operator)
  const second = getOperatorDefaultForm(operator)
  assert.notEqual(first.site_include, second.site_include)
  assert.equal(first.query, 'sys.query')
  assert.equal(first.count, 10)
  assert.equal(first.chunks_per_doc, 3)
  assert.deepEqual(first.outputs, {
    formalized_content: { value: '', type: 'string' },
    json: { value: {}, type: 'object' },
  })
})

test('standalone parameters and tool overrides survive a workflow round trip', () => {
  const operator = Operator.QueritSearch
  assert.equal(operator, 'QueritSearch')
  const params = {
    api_key: 'test-only',
    count: 2,
    chunks_per_doc: 1,
    site_include: ['example.org'],
    site_exclude: [],
    time_range: 'm1',
    country_include: ['gb'],
    language_include: ['en'],
  }
  const search = buildGraphNode(operator, {
    id: 'QueritSearch:news',
    form: { ...params, query: 'sys.query' },
  })
  const tools = [
    { component_name: operator, id: 'search', name: 'news', params },
  ]
  const agent = buildGraphNode(Operator.Agent, {
    id: 'Agent:search',
    form: { tools },
  })
  const dsl = serializeGraphToDsl({
    graph: { nodes: [search, agent], edges: [] },
  })
  const restored = deserializeDslToGraph(dsl).graph
  assert.equal(search.type, 'ragNode')
  assert.deepEqual(
    restored.nodes.find((node) => node.id === search.id)?.data.form,
    search.data.form,
  )
  assert.deepEqual(dsl.components[agent.id]?.obj.params.tools, tools)
  assert.equal(dsl.components[search.id]?.obj.params.query, 'sys.query')
})
