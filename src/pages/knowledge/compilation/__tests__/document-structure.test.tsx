import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { compilationAPI, RAPTOR_DATASET_DOC } from '@/api/knowledge-compilation'
import { setProductLanguage } from '@/locales/i18n'
import { DocumentStructure } from '../document-structure'
import { buildGraphRenderData } from '../../graph/graph-data'
import { LayoutMode } from '../../graph/types'
import { indexGraph } from '../representation-data'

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
        doc: { id: 'doc', dataset_id: 'kb' },
        chunks: [
          { id: 'source', document_id: 'other', content: 'foreign text' },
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
    await render(RAPTOR_DATASET_DOC)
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
    expect(host.querySelector('details li')?.textContent).toContain(
      'Unnamed entity',
    )
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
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
      { from: 'a', to: 'b' },
      { from: 'a', to: 'not-loaded' },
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
