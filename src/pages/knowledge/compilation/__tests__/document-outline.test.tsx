import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { compilationAPI } from '@/api/knowledge-compilation'
import { DocumentOutline, NavigationEntries } from '../document-outline'

it('loads the outline on demand and links only readable documents in the selected dataset', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const navigation = vi.spyOn(compilationAPI, 'navigation').mockResolvedValue({
    clusters: [
      {
        name: 'leaf',
        parent_kwd: 'fruit',
        depth_int: 1,
        md_with_weight: 'Orchard',
        doc_ids_kwd: ['doc', 'private'],
      },
      {
        name: 'fruit',
        parent_kwd: 'root',
        depth_int: 0,
        md_with_weight: 'Food',
        doc_ids_kwd: ['doc', 'private'],
      },
    ],
    documents: [
      {
        doc_id: 'doc',
        parent_kwd: 'leaf',
        depth_int: 2,
        name: 'Harvest',
        md_with_weight: 'Apple trees',
      },
      {
        doc_id: 'notes',
        parent_kwd: 'removed',
        depth_int: 1,
        name: 'Notes',
        md_with_weight: 'Extra notes',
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
    expect(navigation).toHaveBeenCalledWith('dataset', expect.any(AbortSignal))
    await vi.waitFor(async () => {
      await act(async () => {})
      expect(container.textContent).toContain('Food')
    })
    expect(container.textContent).toContain('Extra notes')
    expect(container.textContent).not.toContain('Apple trees')
    await expand()
    expect(container.textContent).toContain('Orchard')
    await expand()
    expect(container.textContent).toContain('Apple trees')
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
    navigation.mockRestore()
    vi.unstubAllGlobals()
  }
})

it('keeps empty and self-referencing groups readable and removable without a toggle', async () => {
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
              clusters: [
                {
                  id: 'cluster',
                  name: 'empty',
                  parent_kwd: 'empty',
                  depth_int: 0,
                  md_with_weight: 'Empty topic',
                  doc_ids_kwd: [],
                },
                {
                  id: 'hidden',
                  name: 'unknown',
                  parent_kwd: 'missing',
                  depth_int: 1,
                  md_with_weight: 'Hidden branch',
                  doc_ids_kwd: ['unreadable'],
                },
              ],
              documents: [],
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
