import type { Edge } from '@xyflow/react'
import { describe, expect, it } from 'vitest'
import { Operator } from '../../constant'
import type { RAGFlowNodeType } from '../../types'
import { insertProblem } from '../insert-rules'
import {
  boxOnCanvas,
  freePlace,
  placeBeside,
  placeBetween,
  sizeForOperator,
} from '../place-node'

const node = (
  id: string,
  x: number,
  y: number,
  extra: Partial<RAGFlowNodeType> = {},
  label: string = Operator.Agent,
) =>
  ({
    id,
    position: { x, y },
    measured: { width: 200, height: 80 },
    data: { label, name: id, form: {} },
    ...extra,
  }) as RAGFlowNodeType
const edge = (source: string, target: string) =>
  ({ id: `${source}-${target}`, source, target }) as Edge
const at = (nodes: RAGFlowNodeType[], id: string) =>
  nodes.find((item) => item.id === id)!.position
const size = sizeForOperator(Operator.Agent)

describe('a place for a new node', () => {
  it('goes beside its source, below what is already there', () => {
    const nodes = [node('a', 100, 0), node('b', 460, 10)]
    const { position } = placeBeside(nodes, nodes[0], size)
    // Right edge of `a`, the gap, half a card.
    expect(position).toEqual({ x: 200 + 56 + 104, y: 90 + 24 })
    expect(placeBeside(nodes, nodes[0], size, true).position).toEqual({
      x: -56 - 104,
      y: 0,
    })
  })

  it('takes the nearest place, above only when asked to', () => {
    const nodes = [node('a', 0, 60)]
    const place = { position: { x: 0, y: 0 } }
    expect(freePlace(nodes, place, size).y).toBe(60 + 80 + 24)
    expect(freePlace(nodes, place, size, true).y).toBe(60 - 24 - 96)
  })

  it('passes over notes and nodes on another surface', () => {
    const nodes = [
      node('note', 0, 0, {}, Operator.Note),
      node('inside', 0, 0, { parentId: 'loop' }),
    ]
    const place = { position: { x: 0, y: 0 } }
    expect(freePlace(nodes, place, size)).toEqual(place.position)
  })
})

describe('room in the middle of an edge', () => {
  const edges = [edge('a', 'b'), edge('b', 'c'), edge('a', 'd')]

  it('leaves everything where it is when the node fits', () => {
    const nodes = [node('a', 0, 0), node('b', 700, 40)]
    const room = placeBetween(nodes, edges, edges[0], size)!
    expect(room.nodes).toBe(nodes)
    expect(room.place.position).toEqual({ x: 350, y: 60 - 48 })
  })

  it('moves only what follows, and the notes beside it', () => {
    const nodes = [
      node('a', 0, 0),
      node('b', 300, 0),
      node('c', 600, 0),
      node('d', 0, 300),
      node('about c', 600, -200, {}, Operator.Note),
      node('about d', 0, 500, {}, Operator.Note),
    ]
    const room = placeBetween(nodes, edges, edges[0], size)!
    const push = 208 + 2 * 56 - 100
    expect(at(room.nodes, 'b')).toEqual({ x: 300 + push, y: 0 })
    expect(at(room.nodes, 'c')).toEqual({ x: 600 + push, y: 0 })
    expect(at(room.nodes, 'about c').x).toBe(600 + push)
    for (const id of ['a', 'd', 'about d'])
      expect(at(room.nodes, id)).toEqual(at(nodes, id))
    expect(room.place.position.x).toBe(100 + 56 + 104)
  })

  it('moves down along a vertical line, and follows a circle once', () => {
    const nodes = [node('a', 0, 0), node('b', 0, 120), node('c', 0, 300)]
    const loop = [...edges, edge('c', 'a'), edge('c', 'b')]
    const room = placeBetween(nodes, loop, loop[0], size)!
    const push = 96 + 2 * 56 - 40
    expect(at(room.nodes, 'a')).toEqual({ x: 0, y: 0 })
    expect(at(room.nodes, 'b')).toEqual({ x: 0, y: 120 + push })
    expect(at(room.nodes, 'c')).toEqual({ x: 0, y: 300 + push })
  })
})

it('finds a node inside a container on the canvas', () => {
  const nodes = [
    node(
      'loop',
      500,
      100,
      { width: 400, height: 250, measured: undefined },
      Operator.Loop,
    ),
    node('child', 200, 60, { parentId: 'loop' }),
  ]
  expect(boxOnCanvas(nodes, 'child')).toEqual({
    left: 400,
    right: 600,
    top: 160,
    bottom: 240,
  })
  expect(boxOnCanvas(nodes, 'gone')).toBeUndefined()
})

it('says why an operator cannot stand between two others', () => {
  const between = { source: Operator.Agent, target: Operator.Message }
  expect(insertProblem(Operator.Switch, between)).toBeUndefined()
  expect(insertProblem(Operator.Message, between)).toBe('last')
  expect(insertProblem(Operator.Tokenizer, between)).toBe('last')
  expect(insertProblem(Operator.Compiler, { source: Operator.Compiler })).toBe(
    'afterSource',
  )
  expect(insertProblem(Operator.Compiler, { target: Operator.Compiler })).toBe(
    'beforeTarget',
  )
  expect(
    insertProblem(Operator.Compiler, { source: Operator.Extractor }),
  ).toBeUndefined()
  // The canvas refuses a second Retrieval after a Retrieval.
  expect(
    insertProblem(Operator.Retrieval, {
      ...between,
      source: Operator.Retrieval,
    }),
  ).toBe('afterSource')
  expect(
    insertProblem(Operator.TokenChunker, {
      source: Operator.Extractor,
      target: Operator.Tokenizer,
    }),
  ).toBe('afterSource')
  expect(
    insertProblem(Operator.Extractor, {
      source: Operator.Parser,
      target: Operator.TokenChunker,
    }),
  ).toBe('beforeTarget')
  expect(insertProblem(Operator.Loop, { inContainer: true })).toBe('nested')
  expect(insertProblem(Operator.Loop, {})).toBeUndefined()
})
