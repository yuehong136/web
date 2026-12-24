import assert from 'node:assert/strict'
import test from 'node:test'
import { NodeChangeset, type Edge } from '@xyflow/react'
import { Operator } from '../constant'
import { hasGraphEdits } from '../hooks/use-fetch-data'
import useGraphStore from '../store'
import type { RAGFlowNodeType } from '../types'
import { selectNodeContents } from '../utils/node-contents'

const node = (id: string, more: Partial<RAGFlowNodeType> = {}) =>
  ({
    id,
    type: 'ragNode',
    position: { x: 0, y: 0 },
    data: { label: Operator.Message, name: id, form: {} },
    ...more,
  }) as RAGFlowNodeType

const edge = { id: 'a-b', source: 'a', target: 'b' } as Edge
const state = () => useGraphStore.getState()
const drag = (id: string, x: number) =>
  state().onNodesChange(
    new NodeChangeset([{ id, type: 'position', position: { x, y: 0 } }]),
  )

test('pointing at an edge is not an edit of the graph', () => {
  const nodes = [node('a'), node('b')]
  useGraphStore.setState({ nodes, edges: [edge] })
  const { edges } = state()

  state().onEdgeMouseEnter?.({} as never, edge)
  assert.equal(state().hoveredEdgeId, 'a-b')
  assert.equal(state().edges, edges)
  assert.equal(hasGraphEdits(state(), { nodes, edges: [edge] } as never), false)

  state().onEdgeMouseLeave?.({} as never, edge)
  assert.equal(state().hoveredEdgeId, '')
  assert.equal(state().edges, edges)
})

test('renaming replaces the renamed node and leaves the others alone', () => {
  const [a, b] = [node('a'), node('b')]
  useGraphStore.setState({ nodes: [a, b], edges: [] })

  state().updateNodeName('a', 'Renamed')

  assert.equal(state().nodes[0].data.name, 'Renamed')
  assert.equal(a.data.name, 'a')
  assert.notEqual(state().nodes[0], a)
  assert.equal(state().nodes[1], b)
})

test('dragging a node keeps the other nodes, also inside a container', () => {
  useGraphStore.setState({
    nodes: [
      node('iteration', {
        type: 'iterationNode',
        position: { x: 120, y: 120 },
        width: 500,
        height: 250,
        data: { label: Operator.Iteration, name: 'iteration', form: {} },
      }),
      node('inner', {
        parentId: 'iteration',
        position: { x: 200, y: 48 },
        width: 208,
        height: 96,
      }),
      node('a'),
    ],
    edges: [],
  })
  // The first change may still settle the layout of the container.
  drag('a', 5)
  const before = state().nodes

  drag('a', 10)

  assert.deepEqual(state().nodes[2].position, { x: 10, y: 0 })
  assert.equal(state().nodes[0], before[0])
  assert.equal(state().nodes[1], before[1])
})

test('node contents change with configuration, not with position', () => {
  useGraphStore.setState({ nodes: [node('a'), node('b')], edges: [] })
  const first = selectNodeContents(state())

  drag('a', 40)
  assert.notEqual(state().nodes, first)
  assert.equal(selectNodeContents(state()), first)

  state().updateNodeName('a', 'Renamed')
  const renamed = selectNodeContents(state())
  assert.notEqual(renamed, first)
  assert.equal(renamed[0].data.name, 'Renamed')

  state().setNodes([...state().nodes, node('c')])
  assert.equal(selectNodeContents(state()).length, 3)
})
