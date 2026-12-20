import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { compilationAPI, RAPTOR_DATASET_DOC } from '@/api/knowledge-compilation'
import { DocumentStructure } from '../document-structure'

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
