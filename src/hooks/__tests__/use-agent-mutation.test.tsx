import { act } from 'react'
import { useWatchAgentChange } from '@/pages/agent/hooks/use-watch-agent-change'
import {
  MemoryRouter,
  Route,
  Routes,
  useNavigate,
  type NavigateFunction,
} from 'react-router'
import { useFetchDataOnMount } from '@/pages/agent/hooks/use-fetch-data'
import useGraphStore from '@/pages/agent/store'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { agentAPI } from '@/api/agent'
import { APIError } from '@/api/client-types'
import { useSetAgent, useUpdateAgentSetting } from '@/hooks/use-agent-mutation'
import {
  agentQueryKeys,
  agentVersionQueryOptions,
} from '@/hooks/use-agent-query'
import { createQueryClient } from '@/lib/query-client'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import type { AgentFlow } from '@/types/agent'

const agentApiMock = vi.hoisted(() => ({
  setAgent: vi.fn(),
  updateSetting: vi.fn(),
}))
const toastMock = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
}))

vi.mock('@/api/agent', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/agent')>()
  return {
    ...actual,
    agentAPI: {
      ...actual.agentAPI,
      setAgent: agentApiMock.setAgent,
      updateSetting: agentApiMock.updateSetting,
    },
  }
})

vi.mock('@/lib/toast', () => ({
  toast: toastMock,
}))

type UpdateSettingMutation = ReturnType<typeof useUpdateAgentSetting>

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)

describe('useSetAgent error feedback ownership', () => {
  async function runFailure(
    options: Parameters<typeof useSetAgent>[0],
    backendMessage = 'unsafe backend detail',
  ): Promise<number> {
    const notifyMutationError = vi.fn()
    const queryClient = createQueryClient({ notifyMutationError })
    const container = document.createElement('div')
    const root = createRoot(container)
    let mutation: ReturnType<typeof useSetAgent>

    function Harness() {
      mutation = useSetAgent(options)
      return null
    }

    document.body.append(container)
    agentApiMock.setAgent.mockRejectedValueOnce(
      new APIError(500, 'SERVER_ERROR', backendMessage),
    )

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Harness />
        </QueryClientProvider>,
      )
    })

    await act(async () => {
      await mutation.setAgent({ title: 'Agent' }).catch(() => undefined)
    })

    await act(async () => root.unmount())
    queryClient.clear()
    container.remove()
    return notifyMutationError.mock.calls.length
  }

  beforeEach(() => {
    agentApiMock.setAgent.mockReset()
    toastMock.success.mockReset()
    toastMock.error.mockReset()
  })

  it('keeps no-toast mutations globally visible unless explicitly silent', async () => {
    expect(await runFailure({ showToast: false })).toBe(1)
    expect(
      await runFailure({
        showToast: false,
        errorFeedback: MutationErrorFeedback.Silent,
      }),
    ).toBe(0)
    expect(await runFailure({ showToast: true })).toBe(0)
  })

  it('never renders backend error details from a locally owned mutation', async () => {
    const secret = 'database-password-do-not-render'

    await runFailure({ showToast: true }, secret)

    expect(toastMock.error).toHaveBeenCalledWith('保存失败')
    expect(JSON.stringify(toastMock.error.mock.calls)).not.toContain(secret)
  })
})

describe('useUpdateAgentSetting cache contract', () => {
  let container: HTMLDivElement
  let root: Root
  let queryClient: QueryClient
  let mutation: UpdateSettingMutation

  function Harness() {
    mutation = useUpdateAgentSetting()
    return null
  }

  beforeEach(async () => {
    agentApiMock.updateSetting.mockReset()
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    })

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Harness />
        </QueryClientProvider>,
      )
    })
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await act(async () => root.unmount())
    queryClient.clear()
    container.remove()
  })

  it('writes the detail cache and invalidates detail and list after success', async () => {
    const id = 'agent-1'
    const detailKey = agentQueryKeys.detail(id)
    queryClient.setQueryData(detailKey, {
      id,
      title: 'Old title',
      description: 'Old description',
      avatar: 'old-avatar.svg',
      permission: 'read',
    } as AgentFlow)
    agentApiMock.updateSetting.mockResolvedValue({ update_time: 1234 })
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries')

    await act(async () => {
      await mutation.updateAgentSetting({
        id,
        title: 'New title',
        description: 'New description',
      })
    })

    expect(queryClient.getQueryData<AgentFlow>(detailKey)).toMatchObject({
      id,
      update_time: 1234,
      title: 'New title',
      description: 'New description',
      avatar: 'old-avatar.svg',
      permission: 'read',
    })
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: agentQueryKeys.lists(),
    })
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: detailKey })
  })

  it('leaves cached settings untouched when the update fails', async () => {
    const id = 'agent-2'
    const detailKey = agentQueryKeys.detail(id)
    const cached = {
      id,
      title: 'Keep title',
      description: 'Keep description',
    } as AgentFlow
    queryClient.setQueryData(detailKey, cached)
    agentApiMock.updateSetting.mockRejectedValue(
      new Error('backend unavailable'),
    )
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries')

    let caught: unknown
    await act(async () => {
      try {
        await mutation.updateAgentSetting({
          id,
          title: 'Do not keep',
          description: 'Do not keep',
        })
      } catch (error) {
        caught = error
      }
    })

    expect(caught).toEqual(new Error('backend unavailable'))
    expect(queryClient.getQueryData(detailKey)).toEqual(cached)
    expect(invalidateQueries).not.toHaveBeenCalled()
  })
})

describe('editor draft ownership during save readback', () => {
  it('keeps newer local prompt edits when an older detail response arrives', async () => {
    const id = 'draft-owner'
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    })
    const flow = {
      id,
      title: 'Draft',
      canvas_type: 'Support',
      dsl: {
        graph: {
          nodes: [
            {
              id: 'Agent:test',
              type: 'agentNode',
              position: { x: 0, y: 0 },
              data: { label: 'Agent', form: { sys_prompt: 'Original' } },
            },
          ],
          edges: [],
        },
      },
    }
    client.setQueryData(agentQueryKeys.detail(id), flow)
    const container = document.createElement('div')
    const root = createRoot(container)
    function Harness() {
      useFetchDataOnMount()
      return null
    }
    // The real query hook resolves its id from the route.
    try {
      await act(async () =>
        root.render(
          <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={['/agent/' + id]}>
              <Routes>
                <Route path="/agent/:id" element={<Harness />} />
              </Routes>
            </MemoryRouter>
          </QueryClientProvider>,
        ),
      )
      expect(useGraphStore.getState().nodes[0].data.form.sys_prompt).toBe(
        'Original',
      )
      await act(async () => {
        client.setQueryData(agentQueryKeys.detail(id), {
          ...flow,
          dsl: {
            graph: {
              ...flow.dsl.graph,
              nodes: flow.dsl.graph.nodes.map((node) => ({
                ...node,
                data: { ...node.data, form: { sys_prompt: 'Server refresh' } },
              })),
            },
          },
        })
      })
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10))
      })
      expect(useGraphStore.getState().nodes[0].data.form.sys_prompt).toBe(
        'Server refresh',
      )
      await act(async () => {
        useGraphStore
          .getState()
          .updateNodeForm('Agent:test', { sys_prompt: 'Newer local draft' })
        client.setQueryData(agentQueryKeys.detail(id), {
          ...flow,
          update_time: 2,
        })
      })
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10))
      })
      expect(useGraphStore.getState().nodes[0].data.form.sys_prompt).toBe(
        'Newer local draft',
      )
    } finally {
      await act(async () => root.unmount())
      client.clear()
      useGraphStore.setState({ nodes: [], edges: [] })
      container.remove()
    }
  })
})

describe('agent route ownership', () => {
  it('drops pending edits and selection before a blank canvas can autosave', async () => {
    vi.useFakeTimers()
    agentApiMock.setAgent.mockReset()
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    })
    for (const id of ['A', 'B']) {
      client.setQueryData(agentQueryKeys.detail(id), {
        id,
        title: id,
        dsl: {
          graph: {
            nodes:
              id === 'A'
                ? [
                    {
                      id: 'Agent:A',
                      type: 'agentNode',
                      position: { x: 0, y: 0 },
                      data: {
                        label: 'Agent',
                        form: { sys_prompt: 'Private A' },
                      },
                    },
                  ]
                : [],
            edges: [],
          },
        },
      })
    }
    // Read 21 s before, A is read once more before anything of it is sent.
    const fetchAgent = vi
      .spyOn(agentAPI, 'fetchAgent')
      .mockResolvedValue(client.getQueryData(agentQueryKeys.detail('A'))!)
    const root = createRoot(document.createElement('div'))
    let navigate!: NavigateFunction
    function Harness() {
      navigate = useNavigate()
      const { hydrated } = useFetchDataOnMount()
      useWatchAgentChange(hydrated)
      return null
    }
    try {
      await act(async () =>
        root.render(
          <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={['/agent/A']}>
              <Routes>
                <Route path="/agent/:id" element={<Harness />} />
              </Routes>
            </MemoryRouter>
          </QueryClientProvider>,
        ),
      )
      await act(async () => {
        useGraphStore
          .getState()
          .updateNodeForm('Agent:A', { sys_prompt: 'Draft A' })
        useGraphStore.setState({ selectedNodeIds: ['Agent:A'] })
      })
      await act(async () => {
        await navigate('/agent/B')
      })
      expect(useGraphStore.getState().selectedNodeIds).toEqual([])
      expect(
        useGraphStore.getState().nodes.map((node) => node.id),
      ).not.toContain('Agent:A')
      await act(async () => {
        await vi.advanceTimersByTimeAsync(21000)
      })
      expect(agentApiMock.setAgent).not.toHaveBeenCalled()
      await act(async () => {
        await navigate('/agent/A')
      })
      expect(useGraphStore.getState().nodes[0].data.form.sys_prompt).toBe(
        'Private A',
      )
      agentApiMock.setAgent.mockResolvedValueOnce({ update_time: 123 })
      await act(async () => {
        useGraphStore
          .getState()
          .updateNodeForm('Agent:A', { sys_prompt: 'Save A' })
      })
      await act(async () => {
        await vi.advanceTimersByTimeAsync(21000)
      })
      expect(agentApiMock.setAgent).toHaveBeenCalledTimes(1)
      expect(agentApiMock.setAgent.mock.calls[0][0]).toMatchObject({
        id: 'A',
        title: 'A',
      })
    } finally {
      await act(async () => root.unmount())
      client.clear()
      fetchAgent.mockRestore()
      vi.useRealTimers()
    }
    expect(useGraphStore.getState().nodes).toEqual([])
  })
})

it('refreshes the same version ID after publishing, scoped to the saved canvas', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  })
  const root = createRoot(document.createElement('div'))
  let save!: ReturnType<typeof useSetAgent>['setAgent']
  function Harness() {
    save = useSetAgent({ showToast: false }).setAgent
    return null
  }
  const detail = agentVersionQueryOptions('A', 'v1')
  const other = agentVersionQueryOptions('B', 'v1')
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Harness />
        </QueryClientProvider>,
      ),
    )
    client.setQueryData(detail.queryKey, { title: 'Draft', release: false })
    client.setQueryData(other.queryKey, { title: 'Other' })
    const publish = { id: 'A', title: 'Published', release: true }
    agentApiMock.setAgent.mockRejectedValueOnce(new Error('Failed to publish'))
    await act(async () => {
      await expect(save(publish)).rejects.toThrow('Failed to publish')
    })
    expect(client.getQueryState(detail.queryKey)?.isInvalidated).toBe(false)
    agentApiMock.setAgent.mockResolvedValueOnce({ update_time: 123 })
    await act(async () => {
      await save(publish)
    })
    expect(client.getQueryState(detail.queryKey)?.isInvalidated).toBe(true)
    expect(client.getQueryState(other.queryKey)?.isInvalidated).toBe(false)
    const updated = await client.fetchQuery({
      ...detail,
      queryFn: async () => publish,
    })
    expect(updated).toMatchObject({ title: 'Published', release: true })
  } finally {
    await act(async () => root.unmount())
    client.clear()
  }
})

it('takes a published agent for changed as soon as its canvas is saved again', async () => {
  const client = new QueryClient()
  const root = createRoot(document.createElement('div'))
  let save!: ReturnType<typeof useSetAgent>['setAgent']
  function Harness() {
    save = useSetAgent({ showToast: false }).setAgent
    return null
  }
  const detail = agentQueryKeys.detail('A')
  const release = () => client.getQueryData<AgentFlow>(detail)?.release
  const dsl = { graph: { nodes: [], edges: [] } }
  agentApiMock.setAgent.mockReset().mockResolvedValue({ update_time: 123 })
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Harness />
        </QueryClientProvider>,
      ),
    )
    client.setQueryData(detail, { id: 'A', title: 'A', release: true })
    await act(() => save({ id: 'A', title: 'Renamed' }))
    expect(release()).toBe(true)
    await act(() => save({ id: 'A', title: 'A', dsl }))
    expect(release()).toBe(false)
    await act(() => save({ id: 'A', title: 'A', dsl, release: true }))
    expect(release()).toBe(true)
  } finally {
    await act(async () => root.unmount())
    client.clear()
  }
})
