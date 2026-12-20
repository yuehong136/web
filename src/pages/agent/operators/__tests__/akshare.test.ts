import assert from 'node:assert/strict'
import test from 'node:test'
import { Operator } from '@/pages/agent/constant'
import { getOperatorDefaultForm } from '@/pages/agent/operators/defaults'
import { agentOperatorRegistry } from '@/pages/agent/operators/registry'
import {
  buildGraphNode,
  serializeGraphToDsl,
} from '@/pages/agent/operators/serializers'

test('an AkShare tool uses a numeric limit and leaves stock input to the agent', () => {
  const op = Operator.AkShare
  assert.equal(agentOperatorRegistry[op].category, 'tool')
  assert.deepEqual(getOperatorDefaultForm(op), { top_n: 10 })
  const tool = { id: 'ak', name: op, component_name: op, params: { top_n: 6 } }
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
