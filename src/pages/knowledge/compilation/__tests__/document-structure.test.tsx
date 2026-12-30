import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { compilationAPI, RAPTOR_DATASET_DOC } from '@/api/knowledge-compilation'
import {
  findOption,
  installFloatingDom,
} from '@/components/ui/__tests__/helpers/floating-dom'
import { setProductLanguage } from '@/locales/i18n'
import { DocumentStructure } from '../document-structure'
import { buildGraphRenderData } from '../../graph/graph-data'
import { LayoutMode } from '../../graph/types'
import { indexGraph } from '../representation-data'
import { mindMapRows } from '../mind-map-data'

it('resolves edges by ID and refuses foreign sources and cross-document drill-down', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const graph = {
    kind: 'raptor',
    template_id: 'raptor',
    template_name: 'RAPTOR Summary',
    entities: [
      {
        id: 'leaf-id',
        name: 'Mercury',
        description: 'Inner planet',
        source_chunk_ids: ['source'],
      },
      {
        id: 'root-id',
        name: 'Planets',
        description: 'Orbits',
        source_chunk_ids: ['source'],
      },
    ],
    relations: [{ from: 'root-id', to: 'leaf-id' }],
  }
  vi.spyOn(compilationAPI, 'structure').mockResolvedValue({
    templates: [graph],
  })
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
    Response.json({
      code: 0,
      data: {
        doc: {
          id: 'doc',
          dataset_id: 'kb',
          chunk_method: 'naive',
          chunk_count: 1,
          token_count: 2,
        },
        chunks: [
          {
            id: 'source',
            document_id: 'other',
            content: 'foreign text',
            available: true,
          },
        ],
        total: 1,
      },
    }),
  )
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const client = new QueryClient()
  const render = async (doc: string) => {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <DocumentStructure
            key={doc}
            doc={doc}
            label="Scope"
            id="kb"
            run="3"
          />
        </QueryClientProvider>,
      ),
    )
    await vi.waitFor(async () => {
      await settle()
      expect(container.textContent).toContain('Orbits')
    })
  }
  const settle = async () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  const button = (label: string) =>
    [...container.querySelectorAll('button')].find(
      (item) => item.textContent === label,
    )
  const source = () =>
    container.querySelector<HTMLButtonElement>(
      '[role=group] button[aria-expanded]:not([role=combobox])',
    )
  try {
    await render('doc')
    expect(container.textContent).toContain('Orbits')
    expect(container.textContent).not.toContain('leaf-id')
    await act(async () => button('Mercury')!.click())
    expect(container.textContent).toContain('Inner planet')
    await act(async () => source()!.click())
    await vi.waitFor(async () => {
      await settle()
      expect(container.querySelector('[role=alert]')).not.toBeNull()
    })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(container.textContent).not.toContain('foreign text')
    await act(async () => button('Planets')!.click())
    expect(container.textContent).toContain('Orbits')
    const input = container.querySelector<HTMLInputElement>(
      'form[role=search] input',
    )!
    const pending = vi
      .mocked(compilationAPI.structure)
      .mockImplementationOnce(() => new Promise(() => {}))
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(input, 'Moon')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('button[type=submit]')!
        .click(),
    )
    const latest = pending.mock.calls.at(-1)!
    expect(latest[2]).toBe('Moon')
    await render(RAPTOR_DATASET_DOC)
    expect(latest[3]?.aborted).toBe(true)
    expect(container.querySelector('[role=search]')).toBeNull()
    expect(pending).toHaveBeenLastCalledWith(
      'kb',
      RAPTOR_DATASET_DOC,
      '',
      expect.any(AbortSignal),
    )
    expect(container.textContent).toContain('Orbits')
    expect(source()).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(1)
  } finally {
    await act(async () => root.unmount())
    container.remove()
    client.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})

it('keeps repeated headings and orphaned nodes accessible even with cyclic edges', async () => {
  const { Representation } = await import('../representation')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const graph = {
    entities: [
      { id: 'a', name: 'Repeated', description: 'first' },
      { id: 'b', name: 'Repeated', description: 'second' },
      { name: 'Orphan' },
    ],
    relations: [
      { from: 'a', to: 'b', type: 'include' },
      { from: 'b', to: 'a', type: 'include' },
      { from: 'a', to: 'missing', type: 'include' },
    ],
  }
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  try {
    await act(async () =>
      root.render(
        <Representation
          graph={graph}
          kind="page_index"
          details={(entity) => <output>{entity.description}</output>}
        />,
      ),
    )
    const headings = [...host.querySelectorAll('ol button')].filter(
      (el) => el.textContent === 'Repeated',
    )
    expect(headings).toHaveLength(2)
    expect(host.querySelectorAll('ol button')).toHaveLength(3)
    await act(async () => (headings[1] as HTMLButtonElement).click())
    expect(host.querySelector('output')?.textContent).toBe('second')
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})

it('calls an entity something where it came without a name', async () => {
  const { Representation } = await import('../representation')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  try {
    await act(async () =>
      root.render(
        <Representation
          graph={{
            entities: [
              { id: '9f2c', name: ' ' },
              { slug: 'kept-slug', name: '' },
            ],
            relations: [],
          }}
          kind="timeline"
          details={(entity) => <output>{entity.name}</output>}
        />,
      ),
    )
    const entries = [...host.querySelectorAll<HTMLElement>('ol button')]
    expect(entries.map((entry) => entry.textContent)).toEqual([
      'Unnamed entity',
      'kept-slug',
    ])
    await act(async () => entries[0].click())
    expect(host.querySelector('output')?.textContent).toBe('Unnamed entity')
    const list = [...host.querySelectorAll('button')].find((button) =>
      button.textContent?.startsWith('Entities (2)'),
    )!
    await act(async () => list.click())
    expect(host.querySelector('ul li')?.textContent).toContain('Unnamed entity')
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})

it('finds a wiki page by alias and keeps its pin across ranking changes until cleared', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const restore = installFloatingDom()
  await setProductLanguage('en-US')
  const { Representation } = await import('../representation')
  const page = {
    slug: 'blue',
    name: 'Blue planet',
    type: 'entity',
    aliases: ['Terra'],
  }
  const other = { slug: 'red', name: 'Red planet', type: 'entity' }
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const render = (entities: (typeof other)[]) =>
    act(async () =>
      root.render(
        <Representation
          graph={{ entities, relations: [] }}
          details={(entity) => <output>{entity.slug}</output>}
        />,
      ),
    )
  try {
    await render([page, other])
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[role="combobox"]')!.click(),
    )
    const search = document.querySelector<HTMLInputElement>('input')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(search, 'terra')
      search.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(findOption('Red planet')).toBeUndefined()
    await act(async () => findOption('Blue planet')!.click())
    expect(host.querySelector('output')?.textContent).toBe(page.slug)
    await render([other, page])
    expect(host.querySelector('output')?.textContent).toBe(page.slug)
    await act(async () =>
      host
        .querySelector<HTMLButtonElement>('button[aria-label^="Clear"]')!
        .click(),
    )
    expect(host.querySelector('output')).toBeNull()
  } finally {
    await act(async () => root.unmount())
    host.remove()
    restore()
    vi.unstubAllGlobals()
  }
})

it('connects wiki pages only by unambiguous loaded slugs, even when IDs or labels collide', () => {
  const graph = {
    entities: [
      { id: 'row-a', type: 'entity', slug: 'a', name: 'Alpha' },
      { id: 'row-b', type: 'entity', slug: 'b', name: 'entity/missing' },
      { id: 'row-c', type: 'entity', slug: 'c', name: 'Gamma' },
      { id: 'row-d', type: 'entity', slug: 'c', name: 'Delta' },
    ],
    relations: [
      { from_type: 'entity', to_type: 'entity', from: 'a', to: 'b' },
      { from_type: 'entity', to_type: 'entity', from: 'b', to: 'missing' },
      { from_type: 'entity', to_type: 'entity', from: 'row-a', to: 'b' },
      { from_type: 'entity', to_type: 'entity', from: 'c', to: 'a' },
      { from_type: 'entity', to_type: 'entity', from: 'b', to: 'c' },
    ],
  }
  const { nodes, edges } = indexGraph(graph, undefined, '?').data
  expect(edges).toEqual([
    expect.objectContaining({ source: nodes[0].id, target: nodes[1].id }),
  ])
})

it('sizes wiki nodes by relative outlinks and drops edges outside the loaded slice', () => {
  const graph = {
    entities: [
      { slug: 'a', name: 'Earth', type: 'entity', weight: 60 },
      { slug: 'b', name: 'Gravity', type: 'concept', weight: 30 },
      { slug: 'c', name: 'Moon', type: 'entity', weight: 0 },
      { slug: 'd', name: 'Dust', type: 'entity' },
      { slug: 'e', name: 'Missing', type: 'entity', weight: Number.NaN },
    ],
    relations: [
      { from_type: 'entity', to_type: 'concept', from: 'a', to: 'b' },
      { from_type: 'entity', to_type: 'concept', from: 'a', to: 'not-loaded' },
    ],
  }
  const { data, entries } = indexGraph(graph, undefined, 'Unnamed')
  const { nodes, edges } = buildGraphRenderData(
    data,
    LayoutMode.FORCE,
    () => 'circle',
  )
  expect(nodes.map((node) => node.data.size)).toEqual([72, 48, 24, 24, 24])
  expect(nodes[1].data).toMatchObject({
    entityType: 'concept',
    label: 'Gravity',
  })
  expect(entries.get(nodes[1].id)?.slug).toBe('b')
  expect(edges).toHaveLength(1)
  expect(edges[0]).toMatchObject({ source: nodes[0].id, target: nodes[1].id })
})

it.each([0, 42])(
  'gives equal wiki weights (%i) the same visible size',
  (weight) => {
    const { data } = indexGraph(
      {
        entities: [
          { name: 'A', weight },
          { name: 'B', weight },
        ],
        relations: [],
      },
      undefined,
      'Unnamed',
    )
    const { nodes } = buildGraphRenderData(
      data,
      LayoutMode.FORCE,
      () => 'circle',
    )
    expect(nodes[0].data.size).toBe(nodes[1].data.size)
    expect(nodes[0].data.size).toBeGreaterThan(0)
    expect(Number.isFinite(nodes[0].data.size)).toBe(true)
  },
)

it('aligns the timeline with ordered edges and retains the sources of repeated events', async () => {
  const { Representation } = await import('../representation')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const graph = {
    entities: [
      {
        id: 'event-b',
        name: 'Review',
        type: 'event',
        source_chunk_ids: ['second'],
      },
      { id: 'day', name: 'Tuesday', type: 'timestamp' },
      {
        id: 'event-a',
        name: 'Review',
        type: 'event',
        source_chunk_ids: ['first'],
      },
    ],
    relations: [
      { from: 'day', to: 'event-a', type: 'ordered' },
      { from: 'event-a', to: 'event-b', type: 'ordered' },
    ],
  }
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  try {
    await act(async () =>
      root.render(
        <Representation
          graph={graph}
          kind="timeline"
          details={(entity) => <output>{entity.source_chunk_ids?.[0]}</output>}
        />,
      ),
    )
    const rows = [...host.querySelectorAll<HTMLButtonElement>('ol button')]
    expect(rows.map((row) => row.textContent)).toEqual([
      'Tuesday',
      'Review',
      'Review',
    ])
    expect(rows[0].querySelector('strong')?.textContent).toBe('Tuesday')
    for (const [index, source] of ['first', 'second'].entries()) {
      await act(async () => rows[index + 1].click())
      expect(host.querySelector('output')?.textContent).toBe(source)
      expect(host.querySelectorAll('ol [aria-pressed="true"]')).toHaveLength(1)
    }
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})

const concepts = {
  entities: [
    { id: 'start', name: 'Research' },
    { id: 'field', name: 'Fieldwork', source_chunk_ids: ['chunk-1'] },
    { id: 'leaf', name: 'Samples' },
    { id: 'other', name: 'Other work' },
    {
      id: 'field',
      name: 'Fieldwork',
      description: 'First site',
      source_chunk_ids: ['chunk-1', '', 'chunk-2'],
    },
  ],
  relations: [
    { from: 'start', to: 'start', type: 'has_branch' },
    { from: 'start', to: 'other', type: 'related_to' },
    { from: 'start', to: 'field', type: 'has_branch' },
    { from: 'start', to: 'field', type: 'has_branch' },
    { from: 'field', to: 'leaf', type: 'has_sub_branch' },
    { from: 'other', to: 'leaf', type: 'has_sub_branch' },
    { from: 'leaf', to: 'start', type: 'has_branch' },
    { from: 'leaf', to: 'missing', type: 'has_branch' },
  ],
}

it('keeps every mind map root and only the first acyclic parent of each node', () => {
  const { data, order, children, entries } = indexGraph(
    concepts,
    'mind_map',
    'Unnamed',
  )
  expect(data.nodes).toHaveLength(4)
  expect(data.edges.map((edge) => [edge.source, edge.target])).toEqual([
    ['node-0', 'node-1'],
    ['node-1', 'node-2'],
  ])
  expect(entries.get('node-1')).toMatchObject({
    description: 'First site',
    source_chunk_ids: ['chunk-1', 'chunk-2'],
  })
  expect(order.map(({ depth }) => depth)).toEqual([0, 1, 2, 0])
  expect(
    mindMapRows(order, children, new Set(['node-0'])).map((row) => row.key),
  ).toEqual(['node-0', 'node-3'])
})

it('merges structure entities by name and type only when IDs are absent', () => {
  const { data, entries } = indexGraph(
    {
      entities: [
        { name: 'Life', type: 'central_topic' },
        { name: 'Sea', type: 'branch', source_chunk_ids: ['a'] },
        { name: 'Sea', type: 'branch', source_chunk_ids: ['b'] },
        { name: 'Air', type: 'branch' },
        { name: 'Air', type: 'keyword' },
      ],
      relations: [
        { from: 'Life', to: 'Sea', type: 'has_branch' },
        { from: 'Life', to: 'Air', type: 'has_branch' },
      ],
    },
    'mind_map',
    'Unnamed',
  )
  expect(data.nodes).toHaveLength(4)
  expect(data.edges).toHaveLength(1)
  expect(entries.get(data.edges[0].target)?.source_chunk_ids).toEqual([
    'a',
    'b',
  ])
})

it('walks and lays out deep branches iteratively', () => {
  const entities = Array.from({ length: 10000 }, (_, i) => ({
    name: String(i),
  }))
  const relations = entities.map(({ name }, i) => ({
    from: name,
    to: String((i + 1) % entities.length),
    type: 'has_sub_branch',
  }))
  const { order, children } = indexGraph(
    { entities, relations },
    'mind_map',
    'Unnamed',
  )
  const rows = mindMapRows(order, children, new Set())
  expect(rows).toHaveLength(entities.length)
  expect(rows.at(-1)).toMatchObject({
    depth: entities.length - 1,
    start: 1,
    end: 2,
  })
})

it('expands branches separately from source selection and hides stale details on collapse', async () => {
  const { Representation } = await import('../representation')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  try {
    await act(async () =>
      root.render(
        <Representation
          graph={concepts}
          kind="mind_map"
          details={(entity) => (
            <output>{entity.source_chunk_ids?.join(',')}</output>
          )}
        />,
      ),
    )
    const panel = host.querySelector('section[aria-label="Mind map"]')!
    const collapse = panel.querySelector<HTMLButtonElement>(
      '[aria-label="Collapse Research"]',
    )!
    const source = () =>
      panel.querySelector<HTMLButtonElement>('button[aria-pressed]')
    expect(panel.querySelectorAll('button[aria-pressed]')).toHaveLength(1)
    expect(source()?.textContent).toBe('Fieldwork')
    await act(async () => source()!.click())
    expect(host.querySelector('output')?.textContent).toBe('chunk-1,chunk-2')
    await act(async () => collapse.click())
    expect(collapse.getAttribute('aria-expanded')).toBe('false')
    expect(source()).toBeNull()
    expect(host.querySelector('output')).toBeNull()
    expect(panel.textContent).toContain('Other work')
    await act(async () => collapse.click())
    expect(source()).not.toBeNull()
    await act(async () =>
      host.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')!.click(),
    )
    expect(host.textContent).toContain('125%')
    await act(async () =>
      host.querySelector<HTMLButtonElement>('[aria-label="Reset"]')!.click(),
    )
    expect(host.textContent).toContain('100%')
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})

it('keeps session graph links while building an acyclic session essence tree', () => {
  const graph = {
    entities: [
      { id: 'one', name: 'Alice' },
      { id: 'two', name: 'Survey', source_chunk_ids: ['first'] },
    ],
    relations: [
      { from: 'one', to: 'two', type: 'mentions' },
      { from: 'two', to: 'one', type: 'mentions' },
      { from: 'one', to: 'unknown', type: 'mentions' },
    ],
  }
  expect(indexGraph(graph, 'session_graph', '?').data.edges).toHaveLength(2)
  const tree = indexGraph(graph, 'session_essence', '?')
  expect(tree.data.edges).toHaveLength(1)
  expect(tree.order.map((row) => row.depth)).toEqual([0, 1])
  expect(tree.entries.get('node-1')?.source_chunk_ids).toEqual(['first'])
  expect(
    indexGraph({ entities: [], relations: [] }, 'empty', '?').data.nodes,
  ).toEqual([])
})

it('drops self loops and missing tree children but keeps each original source attached to its leaf', () => {
  const tree = indexGraph(
    {
      entities: [
        { id: 'root', name: 'Price' },
        {
          id: 'paid',
          name: 'Price (2)',
          source_chunk_ids: ['paid-1', 'paid-2'],
        },
        { id: 'free', name: 'Price (3)', source_chunk_ids: ['free-1'] },
      ],
      relations: [
        { from: 'root', to: 'root', type: 'child' },
        { from: 'root', to: 'paid', type: 'child' },
        { from: 'root', to: 'free', type: 'child' },
        { from: 'paid', to: 'missing', type: 'child' },
        { from: 'free', to: 'paid', type: 'mentions' },
      ],
    },
    'tree',
    '?',
  )
  expect(tree.order.map((row) => row.depth)).toEqual([0, 1, 1])
  expect(tree.children.size).toBe(1)
  expect(tree.children.get('node-0')).toEqual(['node-1', 'node-2'])
  expect(tree.data.edges).toHaveLength(2)
  expect(tree.entries.get('node-1')?.source_chunk_ids).toEqual([
    'paid-1',
    'paid-2',
  ])
  expect(tree.entries.get('node-2')?.source_chunk_ids).toEqual(['free-1'])
})
