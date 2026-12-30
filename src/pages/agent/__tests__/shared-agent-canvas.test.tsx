import { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { agentQueryKeys } from '@/hooks/use-agent-query'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'
import { stubFlowLayout } from '../canvas/__tests__/helpers/flow-layout'
import { resetCanvasState } from '../canvas/canvas-state'
import AgentEditorPage from '../index'
import useGraphStore from '../store'

const { setAgent, fetchAgent } = vi.hoisted(() => ({
  setAgent: vi.fn(),
  fetchAgent: vi.fn(),
}))
vi.mock('@/api/agent', async (original) => {
  const api = await original<typeof import('@/api/agent')>()
  return { ...api, agentAPI: { ...api.agentAPI, setAgent, fetchAgent } }
})

// Leave all save paths mounted for the owner. No node editing UI is needed.
vi.mock('../canvas', () => ({ default: () => null }))
vi.mock('../hooks/use-editor-panels', () => ({
  useEditorPanels: () => ({ panels: null }),
}))

const view = createReactHarness()
const flow = {
  id: 'a1',
  user_id: 'owner',
  title: 'Support',
  permission: 'team',
  update_time: Date.UTC(2026, 0, 1),
  dsl: {
    graph: {
      nodes: [
        {
          id: 'Message:m',
          type: 'messageNode',
          draggable: true,
          selectable: true,
          selected: true,
          position: { x: 0, y: 0 },
          data: {
            label: 'Message',
            name: 'Response',
            form: { content: ['saved'] },
          },
        },
      ],
      edges: [],
    },
  },
}
let client: QueryClient
let router: ReturnType<typeof createMemoryRouter>
const original = useAuthStore.getState().user

const switchTo = (id: string | null) =>
  act(async () => {
    useAuthStore.setState({
      user: id
        ? {
            id,
            tenant_id: id,
            email: '',
            username: id,
            is_active: true,
            created_at: '',
            updated_at: '',
          }
        : null,
    })
  })
const edit = async (text: string) => {
  await act(async () =>
    useGraphStore.getState().updateNodeForm('Message:m', { content: [text] }),
  )
}
const tick = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  stubFlowLayout()
  await setProductLanguage('en-US')
  vi.useFakeTimers()
  setAgent.mockReset().mockResolvedValue({ update_time: flow.update_time + 1 })
  fetchAgent.mockReset().mockResolvedValue(flow)
  client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  })
  client.setQueryData(agentQueryKeys.detail('a1'), flow)
  router = createMemoryRouter(
    [
      { path: '/agent/:id', element: <AgentEditorPage /> },
      { path: '/agent/:id/explore', element: <h1>Trial</h1> },
      { path: '/agents', element: <h1>Agents</h1> },
    ],
    { initialEntries: ['/agent/a1'] },
  )
  await switchTo(null)
  await view.render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
})
afterEach(async () => {
  await view.cleanup()
  router.dispose()
  resetCanvasState()
  client.clear()
  useAuthStore.setState({ user: original })
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  await setProductLanguage('zh-CN')
})

it('opens the shared graph without writes and leaves the authorized trial reachable', async () => {
  expect(document.querySelector('[data-save-state]')).toBeNull()
  await switchTo('member')
  await tick()
  expect(document.body.textContent).toContain(
    i18n.t('chat.aiWorkspace.readOnly'),
  )
  expect(document.querySelector('h1')?.textContent).toBe('Support')
  expect(document.querySelector('.react-flow__node')).toBeTruthy()
  expect(document.querySelector('.react-flow__node.draggable')).toBeNull()
  expect(
    document.querySelector(
      '[data-save-state], input, .react-flow__controls-interactive',
    ),
  ).toBeNull()
  await edit('untrusted local change')
  await tick(21_000)
  expect(setAgent).not.toHaveBeenCalled()
  const trial = [...document.querySelectorAll('button')].find(
    (b) => b.textContent === i18n.t('agent.runtime.viewInExplore'),
  )
  await act(async () => trial!.click())
  expect(router.state.location.pathname).toBe('/agent/a1/explore')
})

it('drops pending saves on an identity switch and allows a fresh owner edit', async () => {
  await switchTo('owner')
  await tick()
  expect(document.querySelector('[data-save-state]')).toBeTruthy()
  await edit('pending')
  await switchTo('member')
  await tick(21_000)
  expect(document.querySelector('[data-save-state]')).toBeNull()
  expect(setAgent).not.toHaveBeenCalled()
  await switchTo('owner')
  await edit('allowed')
  await tick(21_000)
  expect(setAgent).toHaveBeenCalledOnce()
  expect(
    setAgent.mock.calls[0][0].dsl.graph.nodes[0].data.form.content,
  ).toEqual(['allowed'])
})

it('checks the loaded graph when the owner editor mounts, without exposing editing to readers', async () => {
  const beginOnly = {
    ...flow,
    dsl: {
      graph: {
        nodes: [
          {
            id: 'begin',
            type: 'beginNode',
            position: { x: 0, y: 0 },
            data: { label: 'Begin', name: 'Begin', form: { inputs: {} } },
          },
        ],
        edges: [],
      },
    },
  }
  fetchAgent.mockResolvedValue(beginOnly)
  client.setQueryData(agentQueryKeys.detail('a1'), beginOnly)
  await tick()
  await switchTo('owner')
  await tick()
  expect(useGraphStore.getState().nodes.map((node) => node.id)).toEqual([
    'begin',
  ])
  const toggle = () => document.querySelector('[data-overview-toggle]')
  expect(toggle()?.getAttribute('aria-expanded')).toBe('true')
  await switchTo('member')
  await tick()
  expect(toggle()).toBeNull()
  expect(document.body.textContent).toContain(
    i18n.t('chat.aiWorkspace.readOnly'),
  )
  expect(setAgent).not.toHaveBeenCalled()
})
