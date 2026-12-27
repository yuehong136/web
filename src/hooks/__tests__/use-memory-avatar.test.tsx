import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import {
  memoryKeys,
  useMemoryConfig,
  useMemoryDetail,
  useMemoryList,
  useUpdateMemory,
} from '../use-memory'

const api = vi.hoisted(() => ({
  get: vi.fn(),
  getConfig: vi.fn(),
  update: vi.fn(),
  list: vi.fn(),
}))
vi.mock('@/api/memory', () => ({ memoryAPI: { memory: api } }))
vi.mock('@/api/memory-list', () => ({ memoryListAPI: api }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

it('refreshes the sidebar, settings and list after avatar replacement and removal, never on rejection', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const root = createRoot(document.createElement('div'))
  const bank = 'mine'
  let avatar = 'first'
  const row = () => ({ id: bank, avatar })
  api.get.mockImplementation(async () => row())
  api.getConfig.mockImplementation(async () => row())
  api.list.mockImplementation(async () => ({
    memory_list: [row()],
    total_count: 1,
  }))
  api.update.mockImplementation(
    async (_id: string, input: { avatar: string }) => {
      if (input.avatar === 'rejected') throw new Error('rejected')
      avatar = input.avatar
      return row()
    },
  )
  const outside = memoryKeys.detail('another')
  const filtered = memoryKeys.list({ keywords: 'filter' })
  client.setQueryData(outside, { avatar: 'other' })
  client.setQueryData(filtered, { memory_list: [] })
  let save: ReturnType<typeof useUpdateMemory>['mutateAsync']
  function Bank() {
    useMemoryDetail(bank)
    useMemoryConfig(bank)
    useMemoryList()
    save = useUpdateMemory().mutateAsync
    return null
  }
  const assertAvatar = (expected: string) => {
    expect(client.getQueryData(memoryKeys.detail(bank))).toMatchObject({
      avatar: expected,
    })
    expect(client.getQueryData(memoryKeys.config(bank))).toMatchObject({
      avatar: expected,
    })
    expect(client.getQueryData(memoryKeys.list({}))).toMatchObject({
      memory_list: [{ avatar: expected }],
    })
    expect(client.getQueryState(outside)?.isInvalidated).toBe(false)
  }
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Bank />
        </QueryClientProvider>,
      ),
    )
    assertAvatar('first')
    await act(async () => {
      await expect(
        save({ id: bank, data: { avatar: 'rejected' } }),
      ).rejects.toThrow('rejected')
    })
    assertAvatar('first')
    expect(client.getQueryState(filtered)?.isInvalidated).toBe(false)
    for (const next of ['replacement', '']) {
      await act(async () => {
        await save({ id: bank, data: { avatar: next } })
      })
      expect(api.update).toHaveBeenLastCalledWith(bank, { avatar: next })
      assertAvatar(next)
      expect(client.getQueryState(filtered)?.isInvalidated).toBe(true)
    }
    for (const read of [api.get, api.getConfig, api.list])
      expect(read).toHaveBeenCalledTimes(3)
  } finally {
    await act(async () => root.unmount())
    client.clear()
    vi.unstubAllGlobals()
  }
})
