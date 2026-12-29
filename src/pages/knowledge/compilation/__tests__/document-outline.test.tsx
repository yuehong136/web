import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'
import { compilationAPI } from '@/api/knowledge-compilation'
import { DocumentOutline, NavigationEntries } from '../document-outline'

it('loads the outline on demand and links only readable documents in the selected dataset', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const navigation = vi.spyOn(compilationAPI, 'navigation').mockResolvedValue({
    total: 1,
    items: [
      {
        type: 'cluster',
        name: 'fruit',
        parent_kwd: 'root',
        description: 'Food',
        doc_count: 2,
        has_children: true,
      },
      {
        type: 'doc',
        name: 'Notes',
        doc_id: 'notes',
        parent_kwd: 'root',
        description: 'Extra notes',
        doc_count: 1,
        has_children: false,
      },
    ],
  })
  const children = vi
    .spyOn(compilationAPI, 'navigationChildren')
    .mockResolvedValueOnce({
      total: 1,
      items: [
        {
          type: 'cluster',
          name: 'leaf',
          parent_kwd: 'fruit',
          description: 'Orchard',
          doc_count: 2,
          has_children: true,
        },
      ],
    })
    .mockResolvedValueOnce({
      total: 1,
      items: [
        {
          type: 'doc',
          doc_id: 'doc',
          parent_kwd: 'leaf',
          name: 'Harvest',
          description: 'Apple trees',
          doc_count: 1,
          has_children: false,
        },
      ],
    })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const client = new QueryClient()
  const expand = async () => {
    await act(async () => {
      const buttons = container.querySelectorAll('button')
      buttons[buttons.length - 1]!.click()
    })
  }
  try {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={client}>
            <DocumentOutline id="dataset" />
          </QueryClientProvider>
        </MemoryRouter>,
      ),
    )
    expect(navigation).not.toHaveBeenCalled()
    await expand()
    expect(navigation).toHaveBeenCalledWith(
      'dataset',
      '',
      expect.any(AbortSignal),
    )
    await vi.waitFor(async () => {
      await act(async () => {})
      expect(container.textContent).toContain('Food')
    })
    expect(container.textContent).toContain('Extra notes')
    expect(container.textContent).not.toContain('Apple trees')
    expect(children).not.toHaveBeenCalled()
    for (const [index, name, title] of [
      [1, 'fruit', 'Orchard'],
      [2, 'leaf', 'Apple trees'],
    ] as const) {
      await expand()
      await vi.waitFor(async () => {
        await act(async () => {})
        expect(container.textContent).toContain(title)
      })
      expect(children).toHaveBeenNthCalledWith(
        index,
        'dataset',
        name,
        '',
        expect.any(AbortSignal),
      )
    }
    expect(
      Array.from(container.querySelectorAll('a'), (a) =>
        a.getAttribute('href'),
      ),
    ).toEqual([
      '/knowledge/dataset/documents/doc/chunks',
      '/knowledge/dataset/documents/notes/chunks',
    ])
    expect(navigation).toHaveBeenCalledOnce()
  } finally {
    await act(async () => root.unmount())
    container.remove()
    client.clear()
    children.mockRestore()
    navigation.mockRestore()
    vi.unstubAllGlobals()
  }
})

it('keeps empty and inaccessible groups readable and removable without a toggle', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const remove = vi.fn()
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <NavigationEntries
            id="dataset"
            remove={remove}
            data={{
              total: 2,
              items: [
                {
                  type: 'cluster',
                  id: 'cluster',
                  name: 'empty',
                  parent_kwd: 'root',
                  description: 'Empty topic',
                  doc_count: 0,
                  has_children: false,
                },
                {
                  type: 'cluster',
                  id: 'hidden',
                  name: 'unknown',
                  parent_kwd: 'root',
                  description: 'Hidden branch',
                  doc_count: 1,
                  has_children: false,
                },
              ],
            }}
          />
        </MemoryRouter>,
      ),
    )
    expect(container.textContent).toContain('Empty topic')
    expect(container.textContent).toContain('Hidden branch')
    expect(container.textContent).not.toContain('unreadable')
    expect(container.querySelector('a,[aria-expanded]')).toBeNull()
    const controls = container.querySelectorAll('button')
    expect(controls).toHaveLength(2)
    await act(async () => controls[0]!.click())
    expect(remove).toHaveBeenCalledWith('cluster', 'Empty topic', 0)
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

it('renders the full matching path without loading unrelated siblings', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  const root = createRoot(container)
  const children = vi.spyOn(compilationAPI, 'navigationChildren')
  const structure = vi.spyOn(compilationAPI, 'structure').mockResolvedValue({
    templates: [
      {
        template_id: 'overview',
        template_name: 'Outline',
        entities: [
          { name: 'Pears', description: 'Autumn harvest' },
          { name: 'Other', description: 'Not in result' },
        ],
        relations: [],
      },
    ],
  })
  const client = new QueryClient()
  try {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={client}>
            <NavigationEntries
              id="dataset"
              keywords="pear"
              data={{
                total: 1,
                items: [
                  {
                    type: 'doc',
                    name: 'Pear report',
                    doc_id: 'doc',
                    parent_kwd: 'fruit',
                    description: 'First',
                    matched: true,
                    match_kind: 'chapter',
                    matched_chapters: ['Pears'],
                    doc_count: 1,
                    has_children: false,
                  },
                  {
                    type: 'cluster',
                    name: 'fruit',
                    parent_kwd: 'root',
                    description: 'Food',
                    doc_count: 8,
                    has_children: true,
                  },
                ],
              }}
            />
          </QueryClientProvider>
        </MemoryRouter>,
      ),
    )
    expect(container.querySelector('a')?.textContent).toBe('Pear report')
    expect(container.querySelector('mark')).toBeNull()
    expect(children).not.toHaveBeenCalled()
    expect(structure).not.toHaveBeenCalled()
    await act(async () => container.querySelectorAll('button')[1]!.click())
    await vi.waitFor(async () => {
      await act(async () => {})
      expect(container.textContent).toContain('Autumn harvest')
    })
    expect(container.textContent).not.toContain('Not in result')
    expect(structure).toHaveBeenCalledWith(
      'dataset',
      'doc',
      '',
      expect.any(AbortSignal),
    )
  } finally {
    await act(async () => root.unmount())
    children.mockRestore()
    structure.mockRestore()
    client.clear()
    vi.unstubAllGlobals()
  }
})
