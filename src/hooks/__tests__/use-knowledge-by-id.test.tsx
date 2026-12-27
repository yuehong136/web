import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { knowledgeAPI } from '@/api/knowledge'
import { knowledgeKeys } from '../use-knowledge-request'
import { useKnowledgeBasesById } from '../use-knowledge-by-id'
import type { KnowledgeBase } from '@/types/api'

it('resolves saved retrieval choices by unique ID and drops inaccessible or previous-session details', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  const root = createRoot(container)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const ids = ['kb101', 'removed', 'kb21', 'kb101']
  const row = (id: string, name: string) => ({ id, name }) as KnowledgeBase
  const get = vi
    .spyOn(knowledgeAPI.knowledgeBase, 'get')
    .mockImplementation(async (id) => {
      if (id === 'removed') throw new Error('private rejection')
      return row(id, 'current-' + id)
    })
  const list = vi.spyOn(knowledgeAPI.knowledgeBase, 'list')
  function Selection() {
    const { knowledgeBases, isLoading } = useKnowledgeBasesById(ids)
    return (
      <p>
        {isLoading ? 'resolving' : knowledgeBases.map((k) => k.name).join('|')}
      </p>
    )
  }
  const render = async () =>
    act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Selection />
        </QueryClientProvider>,
      ),
    )
  const settle = async (text: string) =>
    vi.waitFor(async () => {
      await act(async () => new Promise((resolve) => setTimeout(resolve, 5)))
      expect(container.textContent).toBe(text)
    })
  try {
    client.setQueryData([...knowledgeKeys.lists(), 'selector', '', ''], {
      pageParams: [1, 2],
      pages: [{ kbs: [] }, { kbs: [row('kb21', 'cached')] }],
    })
    await render()
    await settle('current-kb101|current-kb21')
    expect(get.mock.calls.map(([id]) => id)).toEqual([
      'kb101',
      'removed',
      'kb21',
    ])
    await act(async () => root.render(null))
    client.clear()
    get.mockImplementation(async (id) => {
      if (id !== 'kb21') throw new Error('private rejection')
      return row(id, 'next session')
    })
    await render()
    await settle('next session')
    expect(list).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
    client.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})
