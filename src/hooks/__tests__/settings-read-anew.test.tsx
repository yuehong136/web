import { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { memoryAPI } from '@/api/memory'
import { searchAPI } from '@/api/search'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { memoryKeys, useMemoryConfig } from '../use-memory'
import { searchKeys, useFetchSearchDetail } from '../use-search-request'

const view = createReactHarness()
let client: QueryClient

function MemoryName() {
  return useMemoryConfig('x1').data?.name
}
function SearchName() {
  return useFetchSearchDetail('x1').searchApp?.name
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 300_000 } },
  })
  const now = { id: 'x1', name: 'New name' } as never
  vi.spyOn(memoryAPI.memory, 'getConfig').mockResolvedValue(now)
  vi.spyOn(searchAPI, 'detail').mockResolvedValue(now)
})
afterEach(async () => {
  await view.cleanup()
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.each([
  ['a memory', memoryKeys.config('x1'), MemoryName],
  ['a search app', searchKeys.detail('x1'), SearchName],
])(
  'reads the settings of %s anew when they are opened',
  async (_, key, Name) => {
    // All of them are saved together: an old copy would undo later changes.
    client.setQueryData(key, { id: 'x1', name: 'Old name' })
    await view.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Name />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await vi.waitFor(async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      expect(document.body.textContent).toContain('New name')
    })
  },
)
