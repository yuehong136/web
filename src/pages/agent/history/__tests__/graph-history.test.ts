import type { Edge } from '@xyflow/react'
import { NodeChangeset } from '@xyflow/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { NodeHandleId, Operator } from '../../constant'
import useGraphStore from '../../store'
import type { RAGFlowNodeType } from '../../types'
import {
  hydrateHistory,
  redo,
  settleHistory,
  startHistory,
  undo,
  useHistoryState,
  withoutHistory,
} from '../graph-history'

const node = (id: string, extra: Partial<RAGFlowNodeType> = {}) =>
  ({
    id,
    type: 'ragNode',
    position: { x: 0, y: 0 },
    data: { label: id.split(':')[0], name: id, form: { text: 'saved' } },
    ...extra,
  }) as RAGFlowNodeType
const edge = (source: string, target: string, extra: Partial<Edge> = {}) =>
  ({ id: `${source}-${target}`, source, target, ...extra }) as Edge

const graph = () => useGraphStore.getState()
const text = (id: string) => graph().getNode(id)?.data.form.text
const x = (id: string) => graph().getNode(id)?.position.x
const ids = () => graph().nodes.map(({ id }) => id)
const buttons = () => {
  const { canUndo, canRedo } = useHistoryState.getState()
  return { canUndo, canRedo }
}

const input = (type: string) => window.dispatchEvent(new Event(type))
const type = (id: string, value: string) => {
  input('keydown')
  graph().updateNodeForm(id, { text: value })
}
const change = (item: object) =>
  graph().onNodesChange(new NodeChangeset([item as never]))
const drag = (id: string, ...stops: number[]) => {
  input('pointerdown')
  for (const stop of stops)
    change({
      id,
      type: 'position',
      position: { x: stop, y: 0 },
      dragging: true,
    })
  change({
    id,
    type: 'position',
    position: { x: stops.at(-1), y: 0 },
    dragging: false,
  })
  input('click')
}

let stop: () => void
beforeEach(() => {
  vi.useFakeTimers()
  useGraphStore.setState({
    ...useGraphStore.getInitialState(),
    nodes: [
      node('Begin'),
      node('Agent:a'),
      node('Tool:a'),
      node('Loop:l', { width: 500, height: 250 }),
      node(`${Operator.LoopStart}:s`, { parentId: 'Loop:l' }),
      node('Message:m', { parentId: 'Loop:l', position: { x: 200, y: 60 } }),
    ],
    edges: [
      edge('Begin', 'Agent:a'),
      edge('Agent:a', 'Tool:a', { sourceHandle: NodeHandleId.Tool }),
      edge('Agent:a', 'Loop:l'),
    ],
  })
  // As after loading: start nodes and children are where the rules put them.
  graph().setNodes(graph().nodes)
  stop = startHistory()
})
afterEach(() => {
  stop()
  vi.useRealTimers()
  useGraphStore.setState(useGraphStore.getInitialState())
})

it('makes one step of a whole drag, and none of a click that moved nothing', () => {
  expect(buttons()).toEqual({ canUndo: false, canRedo: false })
  expect(undo()).toBe(false)

  input('pointerdown')
  change({
    id: 'Agent:a',
    type: 'position',
    position: { x: 40, y: 0 },
    dragging: true,
  })
  // The step does not exist before the pointer is released.
  expect(undo()).toBe(false)
  drag('Agent:a', 60, 80, 120)
  drag('Begin', 0)
  expect(x('Agent:a')).toBe(120)

  expect(undo()).toBe(true)
  expect(x('Agent:a')).toBe(0)
  expect(buttons()).toEqual({ canUndo: false, canRedo: true })
  expect(redo()).toBe(true)
  expect(x('Agent:a')).toBe(120)
})

it('makes one step of continuous typing, per node and per pause', () => {
  for (const value of ['a', 'ab', 'abc']) {
    type('Agent:a', value)
    vi.advanceTimersByTime(300)
  }
  type('Message:m', 'other node')
  vi.advanceTimersByTime(1500)
  type('Message:m', 'after a pause')

  undo()
  expect(text('Message:m')).toBe('other node')
  undo()
  expect(text('Message:m')).toBe('saved')
  undo()
  expect(text('Agent:a')).toBe('saved')
  expect(buttons().canUndo).toBe(false)
})

it('keeps a composition in one step however long it takes', () => {
  input('compositionstart')
  type('Agent:a', 'ni')
  vi.advanceTimersByTime(4000)
  type('Agent:a', '你')
  input('compositionend')
  undo()
  expect(text('Agent:a')).toBe('saved')
  expect(buttons().canUndo).toBe(false)
})

it('counts two clicks in one form as two steps', () => {
  for (const value of ['on', 'off']) {
    input('click')
    graph().updateNodeForm('Agent:a', { text: value })
  }
  undo()
  expect(text('Agent:a')).toBe('on')
})

it('restores a value deep inside a form', () => {
  graph().updateNodeForm('Agent:a', { conditions: [{ to: ['Message:m'] }] })
  settleHistory()
  input('click')
  graph().updateNodeForm('Agent:a', ['Begin'], ['conditions', 0, 'to'])
  graph().updateNodeForm('Agent:a', { type: 'object' }, ['outputs', 'json'])
  expect(graph().getNode('Agent:a')?.data.form).toMatchObject({
    conditions: [{ to: ['Begin'] }],
    outputs: { json: { type: 'object' } },
  })
  undo()
  expect(graph().getNode('Agent:a')?.data.form).toEqual({
    text: 'saved',
    conditions: [{ to: ['Message:m'] }],
  })
})

it('forgets a text that was typed and taken back', () => {
  type('Agent:a', 'saved!')
  type('Agent:a', 'saved')
  expect(buttons().canUndo).toBe(false)
})

it('restores a deleted node with its children, tools, edges and form', () => {
  type('Message:m', 'kept')
  const before = { ids: ids(), edges: graph().edges.length }
  input('click')
  graph().deleteNodeById('Loop:l')
  input('click')
  graph().deleteNodeById('Agent:a')
  expect(ids()).toEqual(['Begin'])

  undo()
  undo()
  expect(ids()).toEqual(before.ids)
  expect(graph().edges).toHaveLength(before.edges)
  expect(text('Message:m')).toBe('kept')
  expect(graph().getNode('Message:m')).toMatchObject({
    parentId: 'Loop:l',
    selected: false,
  })
  redo()
  redo()
  expect(ids()).toEqual(['Begin'])
})

it('joins everything one click causes into one step', () => {
  input('click')
  graph().addNode(node('Retrieval:r'))
  graph().setEdges([...graph().edges, edge('Begin', 'Retrieval:r')])
  graph().updateNodeForm('Begin', { text: 'linked' })
  undo()
  expect(ids()).not.toContain('Retrieval:r')
  expect(graph().edges).toHaveLength(3)
  expect(text('Begin')).toBe('saved')
  expect(buttons().canUndo).toBe(false)
})

it('never records selection, measurement, the node picker or a run', () => {
  input('click')
  change({ id: 'Agent:a', type: 'select', selected: true })
  change({
    id: 'Agent:a',
    type: 'dimensions',
    dimensions: { width: 220, height: 90 },
  })
  // A tall child makes its container grow.
  change({
    id: 'Message:m',
    type: 'dimensions',
    dimensions: { width: 220, height: 600 },
  })
  expect(graph().getNode('Loop:l')?.height).toBeGreaterThan(250)
  graph().addNode(node('Placeholder:p'))
  graph().setEdges([...graph().edges, edge('Agent:a', 'Placeholder:p')])
  withoutHistory(() => graph().updateNodeForm('Begin', { text: 'run value' }))
  expect(buttons().canUndo).toBe(false)

  // Undoing an edit leaves all of it alone.
  type('Agent:a', 'edit')
  undo()
  expect(text('Agent:a')).toBe('saved')
  expect(text('Begin')).toBe('run value')
  expect(ids()).toContain('Placeholder:p')
  expect(graph().getNode('Loop:l')?.height).toBeGreaterThan(250)
  expect(graph().getNode('Agent:a')).toMatchObject({
    selected: true,
    measured: { width: 220, height: 90 },
  })
})

it('takes the growth of a container back with the step that caused it', () => {
  const width = () => graph().getNode('Loop:l')?.width
  const before = width()
  input('click')
  graph().addNode(
    node('Message:n', { parentId: 'Loop:l', position: { x: 900, y: 60 } }),
  )
  // The size of a new node is only known once it has been drawn.
  change({
    id: 'Message:n',
    type: 'dimensions',
    dimensions: { width: 220, height: 90 },
  })
  const grown = width()
  expect(grown).toBeGreaterThan(before!)
  undo()
  expect(ids()).not.toContain('Message:n')
  expect(width()).toBe(before)
  redo()
  expect(width()).toBe(grown)
})

it('brings an edge back without the tools it had under the pointer', () => {
  graph().onEdgeMouseEnter!({} as never, graph().edges[0])
  input('click')
  graph().deleteEdgeById('Begin-Agent:a')
  undo()
  expect(graph().edges).toHaveLength(3)
  expect(graph().hoveredEdgeId).toBe('')
})

it('folds what a form writes on opening into the state, keeping redo', () => {
  type('Message:m', 'edit')
  undo()
  input('click')
  settleHistory()
  graph().updateNodeForm('Begin', { text: 'filled in' })
  expect(buttons()).toEqual({ canUndo: false, canRedo: true })
  redo()
  expect(text('Message:m')).toBe('edit')
  expect(text('Begin')).toBe('filled in')
})

it('keeps its steps when the saved graph is read back, not for another graph', () => {
  type('Agent:a', 'edit')
  hydrateHistory(
    () => graph().setNodes(structuredClone(graph().nodes) as RAGFlowNodeType[]),
    false,
  )
  undo()
  expect(text('Agent:a')).toBe('saved')

  type('Agent:a', 'edit')
  hydrateHistory(() => {
    const other = { data: { ...node('Agent:a').data, name: 'other' } }
    graph().setNodes([
      node('Begin'),
      node('Agent:a', other),
      node('Tool:a'),
      node('Message:new'),
    ])
  }, true)
  expect(buttons()).toEqual({ canUndo: false, canRedo: false })
  // An open form would write its old values into the other graph. One that has
  // the values of now stays, with the focus and what is being typed.
  expect(useHistoryState.getState().restored).toEqual({
    'Agent:a': 2,
    'Tool:a': 2,
    'Message:new': 1,
  })
})

it('tells the open form to start over, and closes it with its node', () => {
  const restored = (id: string) => useHistoryState.getState().restored[id]
  type('Agent:a', 'edit')
  drag('Message:m', 260)
  useGraphStore.setState({ clickedNodeId: 'Message:m' })
  undo()
  // Moving back is not a new configuration.
  expect(restored('Message:m')).toBeUndefined()
  undo()
  expect(restored('Agent:a')).toBe(1)
  // The form of a tool edits the agent that owns it.
  expect(restored('Tool:a')).toBe(1)
  expect(graph().clickedNodeId).toBe('Message:m')

  input('click')
  graph().addNode(node('Retrieval:r'))
  useGraphStore.setState({
    clickedNodeId: 'Retrieval:r',
    selectedNodeIds: ['Retrieval:r'],
  })
  undo()
  expect(graph()).toMatchObject({ clickedNodeId: '', selectedNodeIds: [] })
})

it('remembers fifty steps and drops redo after a new edit', () => {
  for (let step = 1; step <= 60; step += 1) {
    input('click')
    graph().updateNodeForm('Agent:a', { text: String(step) })
  }
  let count = 0
  while (undo()) count += 1
  expect(count).toBe(50)
  expect(text('Agent:a')).toBe('10')
  type('Agent:a', 'new')
  expect(buttons()).toEqual({ canUndo: true, canRedo: false })
})

it('keeps the selected tool through another removal but closes an orphan on redo', () => {
  const tools = ['first', 'middle', 'last'].map((id) => ({
    id,
    component_name: Operator.Retrieval,
    name: 'Search',
    params: { query: '{begin@topic}', dataset_ids: [id] },
  }))
  graph().updateNodeForm('Agent:a', { tools })
  input('click')
  graph().updateNodeForm('Agent:a', { tools: [tools[0], tools[2]] })
  useGraphStore.setState({ clickedNodeId: 'Tool:a', clickedToolId: 'last' })
  expect(undo()).toBe(true)
  expect(graph().clickedToolId).toBe('last')
  expect(redo()).toBe(true)
  expect(graph().clickedToolId).toBe('last')
  expect(graph().getNode('Agent:a')?.data.form.tools).toEqual([
    tools[0],
    tools[2],
  ])
  input('click')
  graph().setEdges(graph().edges.filter((item) => item.target !== 'Tool:a'))
  expect(undo()).toBe(true)
  useGraphStore.setState({ clickedNodeId: 'Tool:a', clickedToolId: 'last' })
  expect(redo()).toBe(true)
  expect(graph()).toMatchObject({ clickedNodeId: '', clickedToolId: '' })
})
