import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { datasourceAPI } from '@/api/datasource'
import {
  datasourceKeys,
  useDeleteDataSource,
  useLinkDataSource,
} from '@/hooks/use-datasource-request'
import { createQueryClient } from '@/lib/query-client'

vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
afterEach(() => vi.restoreAllMocks())

it.each(['link', 'unlink', 'delete'] as const)(
  'reads the source again after a %s, which changes how it syncs and where',
  async (action) => {
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
    vi.spyOn(datasourceAPI.connector, action).mockResolvedValue(true as never)
    const client = createQueryClient()
    const cached = [
      datasourceKeys.detail('c1'),
      datasourceKeys.list(),
      datasourceKeys.logs('c1', 1),
      datasourceKeys.byKb('kb-1'),
    ]
    for (const key of cached) client.setQueryData(key, [])

    function Harness() {
      const { link, unlink } = useLinkDataSource('kb-1')
      const { handleDelete } = useDeleteDataSource()
      const run = {
        link: () => link({ connectorId: 'c1' }),
        unlink: () => unlink('c1'),
        delete: () => handleDelete('c1'),
      }
      return <button onClick={() => void run[action]()} />
    }
    const container = document.createElement('div')
    const root = createRoot(container)
    document.body.append(container)
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Harness />
        </QueryClientProvider>,
      ),
    )
    await act(async () => container.querySelector('button')!.click())
    await vi.waitFor(() =>
      expect(
        cached.map((key) => client.getQueryState(key)!.isInvalidated),
      ).toEqual([true, true, true, true]),
    )
    await act(async () => root.unmount())
    client.clear()
    container.remove()
  },
)
