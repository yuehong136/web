import { describe, expect, it } from 'vitest'
import { normalizeGraphResponse } from '@/hooks/use-knowledge-request'
import { APPEARANCE_PRESETS } from '@/themes/appearance'
import type { KnowledgeGraph } from '@/types/api'
import { boxOf, bringInto, fitTo } from '../camera-view'
import { buildGraphRenderData } from '../graph-data'
import { LayoutMode } from '../types'
import { buildTypeLooks } from '../components/graph-node-colors'
import { highlightsFor, statePatch } from '../components/selection-state'
import {
  bestConnected,
  indexGraph,
  litBy,
  searchEntities,
} from '../graph-index'
import {
  descriptionsOf,
  documentIdsOf,
  isDirected,
  relationName,
  typeName,
} from '../graph-text'
import { chooseLabels, shorten, textWidth } from '../label-choice'

const node = (id: string, type = 'A') => ({
  id,
  label: id,
  type,
  properties: {},
})
const edge = (source: string, target: string, properties = {}) => ({
  id: `${source}>${target}`,
  source,
  target,
  label: '',
  properties,
})
const graph = (
  nodes: KnowledgeGraph['nodes'],
  edges: KnowledgeGraph['edges'] = [],
): KnowledgeGraph => ({ nodes, edges })

describe('graph index', () => {
  const index = indexGraph(
    graph(
      [node('hub', 'B'), node('a'), node('b'), node('alone', '')],
      [edge('a', 'hub'), edge('hub', 'b')],
    ),
  )

  it('counts the types, the most common first', () => {
    expect(index.types).toEqual([
      { type: 'A', count: 2 },
      { type: '', count: 1 },
      { type: 'B', count: 1 },
    ])
  })

  it('keeps the neighbours of an entity lit, in either direction', () => {
    const lit = litBy(index, { type: 'node', id: 'hub' })
    expect([...lit.nodes]).toEqual(['hub', 'a', 'b'])
    expect([...lit.edges]).toEqual(['a>hub', 'hub>b'])
  })

  it('keeps both ends of a relation lit', () => {
    const lit = litBy(index, { type: 'edge', id: 'hub>b' })
    expect([...lit.nodes]).toEqual(['hub', 'b'])
    expect([...lit.edges]).toEqual(['hub>b'])
  })

  it('knows when the server has cut the graph off', () => {
    const many = Array.from({ length: 256 }, (_, i) => node(`n${i}`))
    const links = Array.from({ length: 128 }, (_, i) =>
      edge(`n${i}`, `n${i + 1}`),
    )
    expect(index.partial).toBe(false)
    expect(indexGraph(graph(many)).partial).toBe(true)
    expect(indexGraph(graph(many.slice(0, 200), links)).partial).toBe(true)
    expect(
      indexGraph(graph(many.slice(0, 255), links.slice(0, 127))).partial,
    ).toBe(false)
  })

  it('suggests connected entities only', () => {
    expect(bestConnected(index, 9).map(({ id }) => id)).toEqual([
      'hub',
      'a',
      'b',
    ])
  })
})

describe('entity search', () => {
  const index = indexGraph(
    graph(
      [
        node('重排与检索模型'),
        node('检索增强生成'),
        node('检索'),
        node('检索评测'),
        node('OPENSEARCH VECTOR ENGINE'),
      ],
      [edge('检索评测', '重排与检索模型')],
    ),
  )
  const find = (query: string) =>
    searchEntities(index, query, 9).map(({ id }) => id)

  it('puts the exact name first, then names that begin with the query', () => {
    expect(find('检索')).toEqual([
      '检索',
      '检索评测',
      '检索增强生成',
      '重排与检索模型',
    ])
  })
  it('ignores case, width and the order of the words', () => {
    expect(find('ｖｅｃｔｏｒ open')).toEqual(['OPENSEARCH VECTOR ENGINE'])
  })
  it('finds nothing for an empty query', () => {
    expect(find('  ')).toEqual([])
  })
})

describe('graph text', () => {
  it('splits merged descriptions and drops repeated ones', () => {
    expect(
      descriptionsOf({ description: ' One. <SEP>Two.<SEP><SEP>One.' }),
    ).toEqual(['One.', 'Two.'])
    expect(descriptionsOf({})).toEqual([])
  })
  it('counts each source document once', () => {
    expect(documentIdsOf({ source_id: ['d1', 'd2', 'd1'] })).toEqual([
      'd1',
      'd2',
    ])
    expect(documentIdsOf({ source_id: 'd1<SEP>d2' })).toEqual(['d1', 'd2'])
  })
  it('names a relation by its label or its keywords', () => {
    expect(relationName({ ...edge('a', 'b'), label: 'cites' })).toBe('cites')
    expect(relationName(edge('a', 'b', { keywords: ['x', 'y'] }))).toBe('x · y')
    expect(relationName(edge('a', 'b', { keywords: 'x, y，z' }))).toBe(
      'x · y · z',
    )
  })
  it('writes types as words but leaves abbreviations alone', () => {
    expect(typeName('ORGANIZATION')).toBe('Organization')
    expect(typeName('LEGAL ENTITY')).toBe('Legal Entity')
    expect(typeName('GEO')).toBe('GEO')
    expect(typeName('自定义类型')).toBe('自定义类型')
    expect(typeName('iPhone')).toBe('iPhone')
  })
  it('shows a direction only when the server does not deny one', () => {
    const answer = (directed?: boolean) =>
      normalizeGraphResponse({
        graph: { directed, nodes: [{ id: 'a' }], links: [], edges: [] },
      })
    expect(isDirected(answer(false))).toBe(false)
    expect(isDirected(answer(true))).toBe(true)
    expect(isDirected(answer())).toBe(true)
  })
})

describe('graph response', () => {
  it('keeps parallel relations apart and drops what the canvas refuses', () => {
    const { nodes, edges } = normalizeGraphResponse({
      graph: {
        nodes: [{ id: 'a' }, { id: 'b' }, { id: 'a', name: 'again' }],
        edges: [
          { source: 'a', target: 'b', relation: 'first' },
          { source: 'a', target: 'b', relation: 'second' },
          { source: 'a', target: 'cut off' },
          { id: 'b', source: 'b', target: 'a' },
        ],
      },
    })
    expect(nodes.map(({ id }) => id)).toEqual(['a', 'b'])
    expect(edges.map(({ label }) => label)).toEqual(['first', 'second', ''])
    const ids = [...nodes, ...edges].map(({ id }) => id)
    expect(new Set(ids).size).toBe(5)
  })
})

describe('type looks', () => {
  it.each(['light', 'dark'] as const)(
    'gives no two types the same colour (%s)',
    (theme) => {
      const types = Array.from({ length: 45 }, (_, i) => `type ${i}`)
      for (const preset of APPEARANCE_PRESETS) {
        const looks = [...buildTypeLooks(types, theme, preset).values()]
        expect(looks).toHaveLength(45)
        expect(new Set(looks.map(({ color }) => color)).size).toBe(45)
        expect(looks.every(({ color }) => /^#[0-9a-f]{6}$/i.test(color))).toBe(
          true,
        )
      }
    },
  )
  it('tells neighbouring types apart by shape as well', () => {
    const looks = [...buildTypeLooks(['a', 'b', 'c', 'd'], 'light').values()]
    expect(new Set(looks.map(({ shape }) => shape)).size).toBe(4)
  })
})

describe('labels', () => {
  const at = (id: string, x: number, y = 0) => ({ id, text: id, x, y, r: 10 })

  it('cuts by width, so Chinese and English names take the same room', () => {
    expect(shorten('检索增强生成')).toBe('检索增强生成')
    expect(textWidth(shorten('检索增强生成的评测方法与指标体系'))).toBeLessThan(
      13,
    )
    expect(textWidth(shorten('OPENSEARCH VECTOR ENGINE'))).toBeLessThan(13)
  })
  it('leaves out a label that would cover a more important one', () => {
    const candidates = [at('main', 0), at('near', 10), at('far', 400)]
    expect([...chooseLabels(candidates, 1)]).toEqual(['main', 'far'])
  })
  it('keeps labels off other nodes, except the most important ones', () => {
    // Each label lies across the node to its right.
    const row = Array.from({ length: 13 }, (_, i) => at(`${i}`, 0, i * 200))
    const covers = row.map(({ y }) => at(`c${y}`, 18, y + 14))
    const chosen = chooseLabels([...row, ...covers], 1)
    expect(chosen.has('0')).toBe(true)
    expect(chosen.has('12')).toBe(false)
  })
  it('shows more of them closer up', () => {
    const candidates = [at('one', 0), at('two', 20)]
    expect(chooseLabels(candidates, 1).size).toBe(1)
    expect(chooseLabels(candidates, 3).size).toBe(2)
  })
})

describe('camera views', () => {
  const area = { left: 0, top: 0, width: 200, height: 100 }

  it('fits a box without enlarging it endlessly', () => {
    const box = { minX: 0, minY: 0, maxX: 400, maxY: 100 }
    expect(fitTo(box, area, 2)).toEqual({ zoom: 0.5, x: 200, y: 50 })
    expect(fitTo({ ...box, maxX: 1, maxY: 1 }, area, 2).zoom).toBe(2)
  })
  it('moves no further than it has to', () => {
    const view = { zoom: 1, x: 0, y: 0 }
    const box = (x: number) => ({ minX: x, minY: 0, maxX: x + 10, maxY: 10 })
    expect(bringInto(box(20), area, view)).toEqual(view)
    expect(bringInto(box(120), area, view)).toEqual({ ...view, x: 30 })
    expect(bringInto(box(-130), area, view)).toEqual({ ...view, x: -30 })
  })
  it('ignores entities without a position', () => {
    expect(boxOf([{ x: NaN, y: 0, r: 1 }])).toBeNull()
  })
})

describe('highlights', () => {
  const data = graph(
    [node('a'), node('b'), node('c')],
    [edge('a', 'b'), edge('b', 'c')],
  )
  const index = indexGraph(data)

  it('marks the selection, its neighbours and the rest', () => {
    const selection = { type: 'node', id: 'a' } as const
    expect(
      Object.fromEntries(
        highlightsFor(data, selection, litBy(index, selection)),
      ),
    ).toEqual({
      a: 'selected',
      b: 'lit',
      c: 'inactive',
      'a>b': 'lit',
      'b>c': 'inactive',
    })
    expect(highlightsFor(data, null, null).size).toBe(0)
  })
  it('keeps hover dimming separate when the search pin moves or clears', () => {
    const hovered: Record<string, string[]> = {
      a: ['selected', 'hover-inactive'],
      b: ['lit', 'active'],
      c: ['inactive', 'active'],
      'a>b': ['lit', 'hover-inactive'],
      'b>c': ['inactive', 'active'],
    }
    const selection = { type: 'node', id: 'c' } as const
    const patch = statePatch(
      Object.keys(hovered),
      highlightsFor(data, selection, litBy(index, selection)),
      (id) => hovered[id],
    )
    expect(patch).toEqual({
      a: ['inactive', 'hover-inactive'],
      c: ['selected', 'active'],
      'a>b': ['inactive', 'hover-inactive'],
      'b>c': ['lit', 'active'],
    })
    expect(statePatch(['a', 'c'], new Map(), (id) => patch[id])).toEqual({
      a: ['hover-inactive'],
      c: ['active'],
    })
  })
  it('changes only what differs and keeps what is hovered on top', () => {
    const states: Record<string, string[]> = {
      a: ['active'],
      b: ['lit'],
      c: ['selected'],
    }
    const patch = statePatch(
      ['a', 'b', 'c'],
      new Map([
        ['a', 'selected'],
        ['b', 'lit'],
      ] as const),
      (id) => states[id],
    )
    expect(patch).toEqual({ a: ['selected', 'active'], c: [] })
  })
})

it('retains entity notes and distinct positions for isolated nodes sharing a label', () => {
  const rows = buildGraphRenderData(
    graph([
      {
        ...node('one'),
        label: 'Shared',
        properties: { description: ' First <SEP> Second' },
      },
      { ...node('two'), label: 'Shared', properties: { description: '  ' } },
    ]),
    LayoutMode.FORCE,
    () => 'circle',
  )
  expect(rows.nodes.map((n) => n.data?.description)).toEqual([
    'First',
    undefined,
  ])
  expect(rows.nodes[0].style).not.toEqual(rows.nodes[1].style)
  expect(rows.edges).toHaveLength(0)
})
