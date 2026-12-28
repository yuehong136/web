import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { knowledgeAPI } from '@/api/knowledge'
import { setProductLanguage } from '@/locales/i18n'
import type { KnowledgeGraph } from '@/types/api'
import { KnowledgeGraphPage } from '..'

vi.mock('../components/graph-explorer', () => ({
  GraphExplorer: () => <canvas aria-label="graph" />,
}))

let root: Root
let container: HTMLDivElement
let client: QueryClient

beforeEach(async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  container.remove()
  vi.restoreAllMocks()
})

async function open(graph: KnowledgeGraph) {
  vi.spyOn(knowledgeAPI.knowledgeBase, 'getKnowledgeGraph').mockResolvedValue({
    graph,
    mind_map: {},
  })
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/knowledge/kb/graph']}>
          <Routes>
            <Route
              path="/knowledge/:id/graph"
              element={<KnowledgeGraphPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await act(async () => new Promise((resolve) => setTimeout(resolve, 5)))
}

const target = '/knowledge/kb/compilation?view=structure&kind=graph'

it('says an old graph is no longer updated and links to the new one', async () => {
  await open({
    nodes: [{ id: 'A', label: 'A', type: 'PERSON', properties: {} }],
    edges: [],
  })
  expect(container.querySelector('canvas')).not.toBeNull()
  expect(container.textContent).toContain('no longer updated')
  expect(container.querySelector(`a[href="${target}"]`)).not.toBeNull()
})

it('sends a knowledge base without an old graph to the new one', async () => {
  await open({ nodes: [], edges: [] })
  expect(container.querySelector('canvas')).toBeNull()
  expect(container.textContent).not.toContain('no longer updated')
  expect(container.querySelector(`a[href="${target}"]`)).not.toBeNull()
})
