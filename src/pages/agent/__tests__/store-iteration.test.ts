import assert from 'node:assert/strict'
import test from 'node:test'
import { NodeChangeset, Position } from '@xyflow/react'
import { Operator } from '../constant'
import useGraphStore from '../store'
import type { RAGFlowNodeType } from '../types'

function createIterationNodes() {
  return [
    {
      id: 'iteration-1',
      type: 'iterationNode',
      position: { x: 120, y: 120 },
      width: 500,
      height: 250,
      data: { label: Operator.Iteration, name: 'Iteration_1', form: {} },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    },
    {
      id: 'iteration-start-1',
      type: 'iterationStartNode',
      parentId: 'iteration-1',
      position: { x: 24, y: 108 },
      draggable: false,
      data: {
        label: Operator.IterationStart,
        name: 'Iteration Item',
        form: {},
      },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    },
    {
      id: 'agent-1',
      type: 'agentNode',
      parentId: 'iteration-1',
      position: { x: 200, y: 48 },
      width: 208,
      height: 96,
      data: { label: Operator.Agent, name: 'Agent_1', form: {} },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    },
  ] as RAGFlowNodeType[]
}

test('iteration drag keeps the start lane fixed and only grows to the right/bottom', () => {
  useGraphStore.setState({
    nodes: createIterationNodes(),
    edges: [],
  })

  useGraphStore.getState().onNodesChange(
    new NodeChangeset([
      {
        id: 'agent-1',
        type: 'position',
        position: { x: 40, y: 8 },
      },
    ]),
  )

  let nodes = useGraphStore.getState().nodes
  let agentNode = nodes.find((node) => node.id === 'agent-1')
  let startNode = nodes.find((node) => node.id === 'iteration-start-1')
  let iterationNode = nodes.find((node) => node.id === 'iteration-1')

  assert.deepEqual(agentNode?.position, { x: 116, y: 24 })
  assert.deepEqual(startNode?.position, { x: 24, y: 108 })
  assert.equal(iterationNode?.width, 500)
  assert.equal(iterationNode?.height, 250)

  useGraphStore.getState().onNodesChange(
    new NodeChangeset([
      {
        id: 'agent-1',
        type: 'position',
        position: { x: 292, y: 154 },
      },
    ]),
  )

  nodes = useGraphStore.getState().nodes
  agentNode = nodes.find((node) => node.id === 'agent-1')
  startNode = nodes.find((node) => node.id === 'iteration-start-1')
  iterationNode = nodes.find((node) => node.id === 'iteration-1')

  assert.deepEqual(agentNode?.position, { x: 292, y: 154 })
  assert.deepEqual(startNode?.position, { x: 24, y: 108 })
  assert.equal(iterationNode?.width, 560)
  assert.equal(iterationNode?.height, 310)
})

test('iteration deletion includes nested children and agent tools, without following normal output edges', () => {
  const nodes = createIterationNodes()
  const extra = (id: string, label: Operator, parentId?: string) =>
    ({
      ...nodes[2],
      id,
      parentId,
      data: { name: id, label, form: {} },
    }) as RAGFlowNodeType
  nodes.push(
    extra('nested', Operator.Loop, 'agent-1'),
    extra('tool', Operator.Tool),
    extra('child', Operator.Agent),
    extra('answer', Operator.Message),
    extra('begin', Operator.Begin),
  )
  const edges = [
    { id: 'nested-edge', source: 'nested', target: 'answer' },
    { id: 'inbound', source: 'begin', target: 'iteration-start-1' },
    {
      id: 'agent-edge',
      source: 'agent-1',
      target: 'child',
      sourceHandle: 'agentBottom',
    },
    { id: 'tool-edge', source: 'child', target: 'tool', sourceHandle: 'tool' },
    { id: 'outbound', source: 'tool', target: 'answer' },
    { id: 'retained', source: 'begin', target: 'answer' },
  ]
  useGraphStore.setState({
    nodes,
    edges,
    selectedEdgeIds: ['inbound', 'retained'],
    selectedNodeIds: ['child', 'answer'],
    clickedNodeId: 'tool',
    clickedToolId: 'active',
  })
  const state = useGraphStore.getState()
  state.deleteNodeById('iteration-start-1')
  state.deleteNodeById('begin')
  assert.deepEqual(useGraphStore.getState().nodes, nodes)
  state.deleteIterationNodeById('iteration-1')
  const after = useGraphStore.getState()
  assert.deepEqual(
    after.nodes.map((n) => n.id),
    ['answer', 'begin'],
  )
  assert.deepEqual(
    after.edges.map((e) => e.id),
    ['retained'],
  )
  assert.deepEqual(after.selectedNodeIds, ['answer'])
  assert.deepEqual(after.selectedEdgeIds, ['retained'])
  assert.equal(after.clickedNodeId, '')
  assert.equal(after.clickedToolId, '')
})
