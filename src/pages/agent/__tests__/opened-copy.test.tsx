import { act, useLayoutEffect } from 'react'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client-types'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { agentSaved } from '@/hooks/use-agent-mutation'
import { agentQueryKeys } from '@/hooks/use-agent-query'
import { createQueryClient } from '@/lib/query-client'
import { setProductLanguage } from '@/locales/i18n'
import type { AgentDsl } from '@/types/agent'
import { adaptAgentFlow } from '../adapters'
import { agentCanvasData } from '../agent-route-data'
import { LeaveAgentDialog } from '../components/leave-agent-dialog'
import { SaveStatus } from '../components/save-status'
import { renameDraft } from '../draft'
import { useGlobalVariableSheet } from '../global-variable-sheet/hooks'
import { startHistory, undo, useHistoryState } from '../history/graph-history'
import { useAgentTitle } from '../hooks/use-agent-title'
import { useFetchDataOnMount } from '../hooks/use-fetch-data'
import { usePublishAgent } from '../hooks/use-publish-agent'
import { useSaveGraph } from '../hooks/use-save-graph'
import { useWatchAgentChange } from '../hooks/use-watch-agent-change'
import useGraphStore from '../store'

const { setAgent, fetchAgent } = vi.hoisted(() => ({
  setAgent: vi.fn(),
  fetchAgent: vi.fn(),
}))
vi.mock('@/api/agent', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/agent')>()
  return {
    ...actual,
    agentAPI: {
      ...actual.agentAPI,
      setAgent,
      fetchAgent,
      fetchVersions: async () => [],
    },
  }
})

const message = (id: string, text: string) => ({
  id: `Message:${id}`,
  type: 'messageNode',
  position: { x: 0, y: 0 },
  data: { label: 'Message', name: id, form: { content: [text] } },
})
const edge = (source: string, target: string) => ({
  id: `${source}-${target}`,
  source: `Message:${source}`,
  target: `Message:${target}`,
})
const variable = (name: string) => ({
  [name]: { name, type: 'string', value: name },
})
const agent = (title: string, graph: unknown, variables = {}) => ({
  id: 'a1',
  title,
  user_id: 'me',
  update_time: Date.UTC(2026, 0, 1),
  dsl: { graph, variables },
})
/** From an earlier visit, and what another tab made of it since. */
const copy = agent('Support', {
  nodes: [message('m', 'copy'), message('gone', 'old')],
  edges: [edge('m', 'gone')],
})
const newer = agent(
  'Help desk',
  {
    nodes: [message('m', 'newer'), message('added', 'new')],
    edges: [edge('m', 'added')],
  },
  variable('theirs'),
)

let client: QueryClient
let router: ReturnType<typeof createMemoryRouter>
let page: {
  save: () => unknown
  run: () => unknown
  publish: () => unknown
  saving: boolean
  variables: ReturnType<typeof useGlobalVariableSheet>
}
let answers: { resolve: (flow: unknown) => void; reject: (e: Error) => void }[]
const view = createReactHarness()

function Editor() {
  const { flowDetail, hydrated } = useFetchDataOnMount()
  const save = useWatchAgentChange(hydrated)
  const { title, savedTitle } = useAgentTitle(flowDetail)
  const { saveGraph, loading: saving } = useSaveGraph('a1', false)
  const { publish } = usePublishAgent({ id: 'a1', title })
  const variables = useGlobalVariableSheet()
  useLayoutEffect(() => {
    page = {
      save: () => saveGraph(title.trim() || savedTitle),
      run: () => saveGraph(String(flowDetail!.title)),
      publish: () => publish(''),
      saving,
      variables,
    }
  })
  return (
    <>
      <h1>{title}</h1>
      <SaveStatus onRetry={() => void save()} />
      <LeaveAgentDialog save={save} />
    </>
  )
}

const wait = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))
const graph = () => useGraphStore.getState()
const texts = (nodes = graph().nodes) =>
  Object.fromEntries(
    nodes.map(({ id, data }) => [
      id.replace('Message:', ''),
      (data.form as { content: string[] }).content[0],
    ]),
  )
const edit = (id: string, text: string) =>
  act(async () => graph().updateNodeForm(`Message:${id}`, { content: [text] }))
const sent = (call = 0) =>
  setAgent.mock.calls[call][0] as {
    title?: string
    dsl: AgentDsl & Required<Pick<AgentDsl, 'graph'>>
  }
const status = () =>
  document.querySelector<HTMLElement>('[data-save-state]')!.dataset.saveState
/** The server answers every read that is still open. */
const answer = async (flow: unknown) => {
  await act(async () => {
    for (const { resolve } of answers.splice(0)) resolve(flow)
  })
  await wait()
}
const press = async (action: 'save' | 'run' | 'publish') => {
  await act(async () => void page[action]())
  await wait()
}

const visited = () =>
  client.setQueryData(agentQueryKeys.detail('a1'), adaptAgentFlow(copy))
/** The router asks for the agent. */
const ask = () =>
  agentCanvasData({
    params: { id: 'a1' },
    url: new URL('http://localhost/agent/a1'),
    queryClient: client,
  })

/** Opens the agent the way the router does, `age` after it was last read. */
async function open(age = 60_000) {
  visited()
  vi.setSystemTime(Date.now() + age)
  ask()
  await show()
}

async function show() {
  router = createMemoryRouter(
    [
      { path: '/agent/:id', element: <Editor /> },
      { path: '/agents', element: <h1>List</h1> },
    ],
    { initialEntries: ['/agent/a1'] },
  )
  await view.render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  vi.useFakeTimers()
  answers = []
  setAgent.mockReset().mockResolvedValue({ update_time: 1234 })
  fetchAgent
    .mockReset()
    .mockImplementation(
      () => new Promise((resolve, reject) => answers.push({ resolve, reject })),
    )
  client = createQueryClient()
})
afterEach(async () => {
  await view.cleanup()
  router.dispose()
  client.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('shows the copy at once, and what the server has as soon as it says so', async () => {
  await open()
  expect(texts()).toEqual({ m: 'copy', gone: 'old' })
  expect(document.querySelector('h1')?.textContent).toBe('Support')
  await answer(newer)
  expect(texts()).toEqual({ m: 'newer', added: 'new' })
  expect(document.querySelector('h1')?.textContent).toBe('Help desk')
  expect(status()).toBe('saved')
  expect(setAgent).not.toHaveBeenCalled()
})

it.each(['save', 'run', 'publish'] as const)(
  'does not send the copy over a newer canvas: %s',
  async (action) => {
    await open()
    await press(action)
    expect(setAgent).not.toHaveBeenCalled()
    expect(status()).toBe('saving')
    await answer(newer)
    expect(setAgent).toHaveBeenCalledOnce()
    expect(texts(sent().dsl.graph.nodes as never)).toEqual({
      m: 'newer',
      added: 'new',
    })
    expect(sent().title).toBe('Help desk')
    expect(sent().dsl.variables).toEqual(newer.dsl.variables)
  },
)

it('is busy for as long as a save waits, so nobody asks for another one', async () => {
  await open()
  await press('save')
  await act(async () => void page.variables.handleDelete('theirs'))
  expect([page.saving, page.variables.loading]).toEqual([true, true])
  await answer(newer)
  expect([page.saving, page.variables.loading]).toEqual([false, false])
})

it('puts what was edited on the copy on top of the newer canvas', async () => {
  await open()
  const stop = startHistory()
  window.dispatchEvent(new Event('pointerdown'))
  await edit('m', 'mine')
  await act(async () => graph().addNode(message('own', 'mine too') as never))
  await answer(newer)
  const both = { m: 'mine', added: 'new', own: 'mine too' }
  expect(texts()).toEqual(both)
  expect(graph().edges.map(({ id }) => id)).toEqual(['m-added'])
  expect(status()).toBe('unsaved')
  // Who is typing in the form of that node goes on typing there.
  expect(useHistoryState.getState().restored).toEqual({ 'Message:added': 1 })
  // A step back must not take away what the other tab added.
  await act(async () => expect(undo()).toBe(false))
  await wait(20_000)
  expect(texts(sent().dsl.graph.nodes as never)).toEqual(both)
  expect(sent().dsl.variables).toEqual(newer.dsl.variables)
  expect(status()).toBe('saved')
  stop()
})

it('keeps the edit, its steps and the variables when nothing else was changed', async () => {
  await open()
  const stop = startHistory()
  window.dispatchEvent(new Event('pointerdown'))
  await edit('m', 'mine')
  await answer(agent('Support', copy.dsl.graph, variable('theirs')))
  expect(texts()).toEqual({ m: 'mine', gone: 'old' })
  await wait(20_000)
  expect(texts(sent().dsl.graph.nodes as never)).toEqual({
    m: 'mine',
    gone: 'old',
  })
  expect(sent().dsl.variables).toEqual(variable('theirs'))
  await act(async () => expect(undo()).toBe(true))
  expect(texts()).toEqual({ m: 'copy', gone: 'old' })
  stop()
})

it('sends nothing when the server cannot be read, and says so', async () => {
  await open()
  fetchAgent.mockRejectedValue(new APIError(0, 'NETWORK_ERROR', 'offline'))
  await edit('m', 'mine')
  await press('save')
  expect(status()).toBe('failed')
  expect(setAgent).not.toHaveBeenCalled()

  fetchAgent.mockResolvedValue(newer)
  await act(async () => void window.dispatchEvent(new Event('online')))
  await wait()
  expect(status()).toBe('saved')
  expect(texts(sent().dsl.graph.nodes as never)).toEqual({
    m: 'mine',
    added: 'new',
  })
})

it('leaves no failure behind when there was nothing to save', async () => {
  await open()
  fetchAgent.mockRejectedValue(new APIError(0, 'NETWORK_ERROR', 'offline'))
  await press('save')
  expect(status()).toBe('failed')
  await act(async () =>
    document.querySelector<HTMLElement>('[data-save-state] button')!.click(),
  )
  await wait()
  expect(status()).toBe('saved')
  expect(setAgent).not.toHaveBeenCalled()
})

it('takes the edit along on the way out, once the server was read', async () => {
  await open()
  await edit('m', 'mine')
  await act(async () => void router.navigate('/agents'))
  expect(router.state.location.pathname).toBe('/agent/a1')
  await answer(newer)
  expect(router.state.location.pathname).toBe('/agents')
  expect(texts(sent().dsl.graph.nodes as never)).toEqual({
    m: 'mine',
    added: 'new',
  })
})

it('adds a variable to those of now', async () => {
  await open()
  await act(
    async () =>
      void page.variables.handleSubmit({
        name: 'own',
        type: 'string',
        value: 'x',
      } as never),
  )
  await answer(newer)
  expect(Object.keys(sent().dsl.variables!)).toEqual(['theirs', 'own'])
})

it.each([
  ['right after an earlier visit', () => void visited(), 4_000],
  [
    'right after it was renamed in the list',
    () => {
      visited()
      agentSaved(client, 'a1', { title: 'Help desk' }, 1234)
    },
    0,
  ],
])('knows an old copy %s', async (_, before, age) => {
  before()
  vi.setSystemTime(Date.now() + age)
  // The code is there already, so the page can be faster than the request.
  await show()
  await act(async () => ask())
  await press('save')
  expect(setAgent).not.toHaveBeenCalled()
  await answer(newer)
  expect(sent().title).toBe('Help desk')
  expect(texts(sent().dsl.graph.nodes as never)).toEqual({
    m: 'newer',
    added: 'new',
  })
})

it('does not read again what was read for this page', async () => {
  await open()
  await answer(newer)
  let reads = 0
  setAgent.mockImplementation(async () => {
    reads = fetchAgent.mock.calls.length
    return { update_time: 1234 }
  })
  await press('save')
  expect(setAgent).toHaveBeenCalledOnce()
  expect(reads).toBe(1)
})

it('does not bring the old name back with a run that waited for the new one', async () => {
  await open()
  fetchAgent.mockReturnValue(new Promise(() => {}))
  await answer(copy)
  const done: ((value: unknown) => void)[] = []
  setAgent.mockImplementation(() => new Promise((next) => done.push(next)))
  await act(async () => renameDraft('Front desk', 'Support'))
  await press('save')
  await press('run')
  await act(async () => done[0]({ update_time: 1234 }))
  await wait()
  await act(async () => done[1]({ update_time: 1235 }))
  expect(setAgent.mock.calls.map(([{ title }]) => title)).toEqual([
    'Front desk',
    'Front desk',
  ])
})
