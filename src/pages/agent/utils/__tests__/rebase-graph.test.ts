import type { Edge } from '@xyflow/react'
import { expect, it } from 'vitest'
import type { IGraph, RAGFlowNodeType } from '../../types'
import { rebaseGraph } from '../rebase-graph'

const node = (id: string, text = 'saved', parentId?: string) =>
  ({
    id,
    type: 'ragNode',
    position: { x: 0, y: 0 },
    parentId,
    data: { label: id.split(':')[0], name: id, form: { text } },
  }) as RAGFlowNodeType
const edge = (source: string, target: string) =>
  ({ id: `${source}-${target}`, source, target }) as Edge
const read = ({ nodes, edges }: IGraph) => ({
  nodes: Object.fromEntries(
    nodes.map(({ id, data }) => [id, (data.form as { text: string }).text]),
  ),
  edges: edges.map(({ id }) => id),
})

const base: IGraph = {
  nodes: [node('Begin'), node('Loop:l'), node('Message:m', 'saved', 'Loop:l')],
  edges: [edge('Begin', 'Loop:l')],
}

it('keeps what either side did, and the own text where both wrote', () => {
  const mine: IGraph = {
    nodes: [node('Begin', 'mine'), node('Agent:own', 'mine')],
    edges: [edge('Begin', 'Agent:own')],
  }
  const theirs: IGraph = {
    nodes: [...base.nodes.with(0, node('Begin', 'theirs')), node('Agent:new')],
    edges: [...base.edges, edge('Loop:l', 'Agent:new')],
  }
  expect(read(rebaseGraph(mine, base, theirs))).toEqual({
    nodes: { Begin: 'mine', 'Agent:new': 'saved', 'Agent:own': 'mine' },
    edges: ['Begin-Agent:own'],
  })
})

it('leaves nothing hanging on a node the other side removed', () => {
  const mine: IGraph = {
    nodes: [...base.nodes, node('Message:own', 'mine', 'Loop:l')],
    edges: [...base.edges, edge('Message:m', 'Message:own')],
  }
  const theirs: IGraph = { nodes: [node('Begin')], edges: [] }
  expect(read(rebaseGraph(mine, base, theirs))).toEqual({
    nodes: { Begin: 'saved' },
    edges: [],
  })
})
