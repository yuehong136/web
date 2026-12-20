import assert from 'node:assert/strict'
import test from 'node:test'
import { Operator } from '@/pages/agent/constant'
import { buildDslOperatorParams, getOperatorDefaultForm } from '../defaults'
import { agentOperatorRegistry } from '../registry'
import { buildGraphNode, serializeGraphToDsl } from '../serializers'

test('a standalone crawler accepts an input URL and declares the extracted text without a proxy', () => {
  const crawler = Operator.Crawler
  assert.equal(
    agentOperatorRegistry[crawler].descriptionKey,
    'flow.crawlerDescription',
  )
  assert.deepEqual(getOperatorDefaultForm(crawler), {
    query: 'sys.query',
    extract_type: 'markdown',
    outputs: { formalized_content: { type: 'string', value: '' } },
  })
  const params = buildDslOperatorParams(crawler, {
    query: 'Begin:form@url',
    extract_type: 'html',
  })
  assert.equal(params.query, 'Begin:form@url')
  assert.equal(params.extract_type, 'html')
})

test('the agent supplies the crawler URL at call time and preserves the selected extraction mode', () => {
  const tool = {
    id: 'page',
    name: Operator.Crawler,
    component_name: Operator.Crawler,
    params: { extract_type: 'content' },
  }
  const agent = buildGraphNode(Operator.Agent, {
    id: 'Agent:one',
    form: { tools: [tool] },
  })
  const dsl = serializeGraphToDsl({
    graph: { nodes: [agent], edges: [] },
    baseDsl: {
      history: [],
      messages: [],
      reference: [],
      globals: {},
      variables: {},
      retrieval: [],
    },
  })
  assert.deepEqual(dsl.components['Agent:one']?.obj.params.tools, [tool])
})
