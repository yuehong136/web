// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { llmKeys, useFetchFactories, useFetchMyLLMs } from '../use-llm-request'
import { ModelOwner } from '../model-owner'
import { useModelIdentity } from '@/components/models/model-identity'
import { llmAPI } from '@/api/llm'

vi.mock('@/api/llm', () => ({
  llmAPI: { getMyLLMs: vi.fn(), getFactories: vi.fn() },
}))

type Snapshot = { myLLMs: object; factories: unknown[]; label?: string }
let root: Root, client: QueryClient, snapshots: Snapshot[]

function Probe({ onRender }: { onRender: (snapshot: Snapshot) => void }) {
  const { myLLMs } = useFetchMyLLMs()
  const { factories } = useFetchFactories()
  const { label } = useModelIdentity({ reference: 'a'.repeat(32) })
  onRender({ myLLMs, factories, label })
  return null
}
async function render(owner?: string | null) {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <ModelOwner.Provider value={owner}>
          <Probe onRender={(snapshot) => snapshots.push(snapshot)} />
        </ModelOwner.Provider>
      </QueryClientProvider>,
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

beforeEach(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  root = createRoot(document.createElement('div'))
  snapshots = []
})
afterEach(() => {
  act(() => root.unmount())
  client.clear()
})

// Memo/effect dependencies on these values must not change on every render
// while the lists are unavailable (the knowledge settings form reset loop).
it.each([
  ['pending', () => new Promise<never>(() => {})],
  ['rejected', () => Promise.reject(new Error('Models unavailable'))],
])(
  'returns the same empty model lists across renders while %s',
  async (_state, load) => {
    vi.mocked(llmAPI.getMyLLMs).mockImplementation(load)
    vi.mocked(llmAPI.getFactories).mockImplementation(load)
    await render()
    await render()
    expect(snapshots.length).toBeGreaterThan(1)
    const [first, last] = [snapshots[0], snapshots.at(-1)!]
    expect(last.myLLMs).toEqual({})
    expect(last.myLLMs).toBe(first.myLLMs)
    expect(last.factories).toEqual([])
    expect(last.factories).toBe(first.factories)
  },
)

it('retains last successful model identity when a refresh fails', async () => {
  const models = {
    DeepSeek: {
      tags: 'chat',
      llm: [
        { id: '56', name: 'deepseek-v4', type: 'chat' as const, used_token: 0 },
      ],
    },
  }
  vi.mocked(llmAPI.getMyLLMs).mockResolvedValue(models)
  vi.mocked(llmAPI.getFactories).mockResolvedValue([])
  await render()
  vi.mocked(llmAPI.getMyLLMs).mockRejectedValue(new Error('offline'))
  await act(async () => client.refetchQueries({ queryKey: llmKeys.myLLMs() }))
  await render()
  expect(client.getQueryState(llmKeys.myLLMs())?.status).toBe('error')
  expect(snapshots.at(-1)?.myLLMs).toEqual(models)
})

it('keeps the model picker and read-only name scoped to the same owner through load, switch and revoked access', async () => {
  vi.mocked(llmAPI.getFactories).mockResolvedValue([])
  const load = vi
    .mocked(llmAPI.getMyLLMs)
    .mockReset()
    .mockImplementation(async (params) => {
      const name = params?.owner_tenant_id ?? 'personal'
      return {
        Example: {
          tags: 'chat',
          llm: [{ id: 'a'.repeat(32), name, type: 'chat', used_token: 0 }],
        },
      }
    })
  await render(null)
  expect(load).not.toHaveBeenCalled()
  for (const owner of [undefined, 'first', 'second']) {
    await render(owner)
    await render(owner)
    expect(snapshots.at(-1)?.label).toBe(owner ?? 'personal')
  }
  load.mockRejectedValue(new Error('Access revoked'))
  await act(async () =>
    client.refetchQueries({ queryKey: llmKeys.myLLMs('first') }),
  )
  await render('first')
  await render('first')
  expect(snapshots.at(-1)?.label).toBeUndefined()
  expect(snapshots.at(-1)?.myLLMs).toEqual({})
  await render('second')
  expect(snapshots.at(-1)?.label).toBe('second')
})
