import { act } from 'react'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { createMemoryRouter, useParams } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { TooltipProvider } from '@/components/ui/tooltip'
import { agentQueryKeys } from '@/hooks/use-agent-query'
import { createQueryClient } from '@/lib/query-client'
import i18n, { setProductLanguage } from '@/locales/i18n'
import type { AgentDsl } from '@/types/agent'
import { adaptAgentFlow } from '../../adapters'
import { LeaveAgentDialog } from '../../components/leave-agent-dialog'
import { useFetchDataOnMount } from '../../hooks/use-fetch-data'
import { useSaveGraph } from '../../hooks/use-save-graph'
import { useWatchAgentChange } from '../../hooks/use-watch-agent-change'
import { SharePanel } from '../share-panel'
import {
  defaultWidgetSettings,
  widgetSettingsGlobalKey,
  type WidgetSettings,
} from '../widget-settings'

const { setAgent, fetchAgent, toast } = vi.hoisted(() => ({
  setAgent: vi.fn(),
  fetchAgent: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@/lib/toast', () => ({ toast }))
vi.mock('@/api/agent', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/agent')>()
  return {
    ...actual,
    agentAPI: { ...actual.agentAPI, setAgent, fetchAgent },
  }
})

const agent = (id: string) => ({
  id,
  title: `Agent ${id}`,
  dsl: {
    graph: {
      nodes: [
        {
          id: `Message:${id}`,
          type: 'messageNode',
          position: { x: 0, y: 0 },
          data: { label: 'Message', name: id, form: { content: [id] } },
        },
      ],
      edges: [],
    },
  },
})

let client: QueryClient
let router: ReturnType<typeof createMemoryRouter>
let nativeDialog: ReturnType<typeof stubNativeDialog>
let answerFirst: (value: unknown) => void
const view = createReactHarness()

function Editor() {
  const { id = '' } = useParams()
  const { flowDetail, hydrated } = useFetchDataOnMount()
  const save = useWatchAgentChange(hydrated)
  const { saveGraph } = useSaveGraph(id, false)
  if (!flowDetail) return null
  return (
    <>
      <button type="button" onClick={() => void saveGraph(`Agent ${id}`)}>
        Save
      </button>
      <LeaveAgentDialog save={save} />
      <SharePanel
        open
        onOpenChange={() => {}}
        agentId={id}
        title={`Agent ${id}`}
        betaToken="public"
        onRefreshToken={() => {}}
        globals={flowDetail.dsl.globals}
      />
    </>
  )
}

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30))
  })
const button = (label: string) =>
  [...document.querySelectorAll('button')].find(
    (item) => item.textContent === label,
  )!
const saveOptions = () => button(i18n.t('agent.shareEmbed.saveSettings'))
const sent = (call: number) =>
  setAgent.mock.calls[call][0] as { id: string; dsl: AgentDsl }

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  nativeDialog = stubNativeDialog()
  await setProductLanguage('en-US')
  setAgent
    .mockReset()
    .mockResolvedValue({ update_time: 1234 })
    .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
  fetchAgent.mockReset().mockImplementation(async (id: string) => agent(id))
  client = createQueryClient()
  for (const id of ['a1', 'b2'])
    client.setQueryData(agentQueryKeys.detail(id), adaptAgentFlow(agent(id)))
  router = createMemoryRouter(
    [
      { path: '/agent/:id', element: <Editor /> },
      { path: '/agents', element: <h1>List</h1> },
    ],
    { initialEntries: ['/agent/a1'] },
  )
  await view.render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <RouterProvider router={router} />
      </TooltipProvider>
    </QueryClientProvider>,
  )
  await settle()
})
afterEach(async () => {
  await view.cleanup()
  router.dispose()
  client.clear()
  nativeDialog.restore()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it.each(['/agents', '/agent/b2'])(
  'sends no other canvas once the editor was left for %s',
  async (path) => {
    await act(async () => button('Save').click())
    await act(async () => saveOptions().click())
    // Nothing on the canvas changed, so nothing holds the way out.
    await act(async () => void router.navigate(path))
    expect(router.state.location.pathname).toBe(path)
    await act(async () => answerFirst({ update_time: 1234 }))
    await settle()
    expect(setAgent).toHaveBeenCalledOnce()
    expect(sent(0).id).toBe('a1')
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      i18n.t('agent.shareEmbed.settingsSaveFailed'),
    )
  },
)

it('waits its turn, shows that, and sends the open canvas', async () => {
  await act(async () => button('Save').click())
  expect(saveOptions().disabled).toBe(false)
  await act(async () => saveOptions().click())
  expect(saveOptions().disabled).toBe(true)
  await act(async () => answerFirst({ update_time: 1234 }))
  await settle()
  expect(saveOptions().disabled).toBe(false)
  expect(setAgent).toHaveBeenCalledTimes(2)
  expect(sent(1).dsl.graph!.nodes.map(({ id }) => id)).toEqual(['Message:a1'])
  expect(sent(1).dsl.globals).toHaveProperty(['sys.widget_settings'])
  expect(toast.success).toHaveBeenCalledExactlyOnceWith(
    i18n.t('agent.shareEmbed.settingsSaved'),
  )
})

const withOptions = (id: string, options: Partial<WidgetSettings>) => {
  const flow = agent(id)
  const globals = {
    [widgetSettingsGlobalKey]: {
      ...defaultWidgetSettings,
      locale: 'en-US',
      ...options,
    },
  }
  return { ...flow, dsl: { ...flow.dsl, globals } }
}
const input = (selector: string) =>
  document.querySelector<HTMLInputElement>(selector)!
const avatar = () => input('#agent-share-avatar')

it('keeps what is changed back while the options are being saved', async () => {
  await act(async () => avatar().click())
  await act(async () => saveOptions().click())
  await act(async () => avatar().click())
  fetchAgent.mockResolvedValue(withOptions('a1', { visibleAvatar: false }))
  await act(async () => answerFirst({ update_time: 1234 }))
  await settle()
  expect(avatar().ariaChecked).toBe('true')

  await act(async () => saveOptions().click())
  await settle()
  expect(sent(1).dsl.globals![widgetSettingsGlobalKey]).toHaveProperty(
    'visibleAvatar',
    true,
  )
})

it.each(['before', 'after'])(
  'puts what was changed here on options saved elsewhere, asked to save %s they are read',
  async (moment) => {
    let answer!: (flow: unknown) => void
    const read = new Promise((resolve) => (answer = resolve))
    fetchAgent.mockImplementation(() => read)
    setAgent.mockReset().mockResolvedValue({ update_time: 1234 })
    // The copy of an earlier visit.
    client.setQueryData(
      agentQueryKeys.detail('b2'),
      adaptAgentFlow(withOptions('b2', { widgetTitle: 'Old' })),
      { updatedAt: 1 },
    )
    await act(async () => void router.navigate('/agent/b2'))
    await settle()
    await act(async () => avatar().click())

    if (moment === 'before') await act(async () => saveOptions().click())
    expect(setAgent).not.toHaveBeenCalled()
    // Meanwhile the options were saved in another tab, all of them.
    const elsewhere = { embedType: 'widget', widgetTitle: 'New' } as const
    await act(async () => answer(withOptions('b2', elsewhere)))
    await settle()
    expect(input('input[value="widget"]').checked).toBe(true)
    expect(avatar().ariaChecked).toBe('false')
    if (moment === 'after') await act(async () => saveOptions().click())
    await settle()

    expect(setAgent).toHaveBeenCalledOnce()
    expect(sent(0).dsl.globals![widgetSettingsGlobalKey]).toEqual({
      ...defaultWidgetSettings,
      locale: 'en-US',
      ...elsewhere,
      visibleAvatar: false,
    })
  },
)
