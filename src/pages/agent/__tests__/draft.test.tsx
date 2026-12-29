import { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client-types'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { ROUTES } from '@/constants'
import { agentQueryKeys } from '@/hooks/use-agent-query'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { editNote, resetCanvasState } from '../canvas/canvas-state'
import { LeaveAgentDialog } from '../components/leave-agent-dialog'
import { SaveStatus } from '../components/save-status'
import { renameDraft, useAgentDraft } from '../draft'
import { startHistory, undo, useHistoryState } from '../history/graph-history'
import { useFetchDataOnMount } from '../hooks/use-fetch-data'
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
    agentAPI: { ...actual.agentAPI, setAgent, fetchAgent },
  }
})

const flow = {
  id: 'a1',
  title: 'Support',
  update_time: Date.UTC(2026, 0, 1),
  dsl: {
    graph: {
      nodes: [
        {
          id: 'Message:m',
          type: 'messageNode',
          position: { x: 0, y: 0 },
          data: { label: 'Message', name: 'm', form: { content: ['saved'] } },
        },
      ],
      edges: [],
    },
  },
}

let client: QueryClient
let router: ReturnType<typeof createMemoryRouter>
const view = createReactHarness()

function Editor() {
  const { hydrated } = useFetchDataOnMount()
  const save = useWatchAgentChange(hydrated)
  const { saveGraph } = useSaveGraph('a1', false)
  return (
    <>
      <SaveStatus updatedAt={flow.update_time} onRetry={() => void save()} />
      <LeaveAgentDialog save={save} />
      <button type="button" onClick={() => void saveGraph('Support')}>
        Save now
      </button>
    </>
  )
}

const wait = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))
const edit = async (text: string) => {
  await act(async () =>
    useGraphStore.getState().updateNodeForm('Message:m', { content: [text] }),
  )
}
const go = async (path: string) => {
  await act(async () => {
    void router.navigate(path)
  })
  await wait()
}
const status = () => document.querySelector<HTMLElement>('[data-save-state]')!
const dialog = () => document.querySelector('[role="alertdialog"]')
const button = (key: string) =>
  [...document.querySelectorAll('button')].find(
    (item) => item.textContent === i18n.t(key),
  )!
const click = async (key: string) => {
  await act(async () => button(key).click())
  await wait()
}
const canUnload = () =>
  window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
const sentText = (call: number) =>
  setAgent.mock.calls[call][0].dsl.graph.nodes[0].data.form.content[0]

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  vi.useFakeTimers()
  setAgent.mockReset()
  setAgent.mockResolvedValue({ update_time: flow.update_time + 2000 })
  // Read back whatever was saved last, as the server does.
  fetchAgent.mockImplementation(async () => ({
    ...flow,
    ...setAgent.mock.calls.at(-1)?.[0],
  }))
  client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  })
  client.setQueryData(agentQueryKeys.detail('a1'), flow)
  router = createMemoryRouter(
    [
      { path: '/agent/:id', element: <Editor /> },
      { path: '/agents', element: <h1>List</h1> },
      { path: ROUTES.LOGIN, element: <h1>Sign in</h1> },
    ],
    { initialEntries: ['/agent/a1'] },
  )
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
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('says what is saved, and saves 20 s after the last change', async () => {
  expect(status().dataset.saveState).toBe('saved')
  expect(status().textContent).toMatch(/^Saved \d/)
  expect(canUnload()).toBe(true)

  await edit('one')
  expect(status().dataset.saveState).toBe('unsaved')
  expect(canUnload()).toBe(false)
  await wait(15_000)
  await edit('two')
  await wait(15_000)
  expect(setAgent).not.toHaveBeenCalled()

  let answer!: (value: unknown) => void
  setAgent.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
  await wait(5_000)
  expect(sentText(0)).toBe('two')
  expect(status().dataset.saveState).toBe('saving')
  // Typed while the save is on its way: that part is not saved.
  await edit('three')
  await act(async () => answer({ update_time: flow.update_time + 300 }))
  await wait()
  expect(status().dataset.saveState).toBe('unsaved')
  await wait(20_000)
  expect(sentText(1)).toBe('three')
  expect(status().dataset.saveState).toBe('saved')
  expect(canUnload()).toBe(true)

  // Nothing to save: no new version on the server.
  await wait(60_000)
  expect(setAgent).toHaveBeenCalledTimes(2)
})

it('goes back to saved when the change is taken back', async () => {
  await edit('one')
  await edit('saved')
  expect(status().dataset.saveState).toBe('saved')
})

it('stays saved when the saved graph is read back with defaults filled in', async () => {
  // Drawn on the canvas an edge has no type; read back it has one.
  await act(async () =>
    useGraphStore.getState().addEdge({
      source: 'Message:m',
      sourceHandle: 'start',
      target: 'Message:m',
      targetHandle: 'end',
    }),
  )
  expect(status().dataset.saveState).toBe('unsaved')
  await click('Save now')
  await wait()
  expect(useGraphStore.getState().edges[0].type).toBe('buttonEdge')
  expect(status().dataset.saveState).toBe('saved')
})

it('keeps a failed save in view until one gets through', async () => {
  setAgent.mockRejectedValueOnce(new Error('offline'))
  await edit('one')
  await wait(20_000)
  expect(status().dataset.saveState).toBe('failed')
  expect(status().querySelector('[role="alert"]')?.textContent).toBeTruthy()
  await edit('two')
  expect(status().dataset.saveState).toBe('failed')

  setAgent.mockRejectedValueOnce(new Error('offline'))
  await click('agent.editor.saveState.retry')
  expect(status().dataset.saveState).toBe('failed')
  expect(document.activeElement).toBe(status())
  await act(async () => void window.dispatchEvent(new Event('online')))
  await wait()
  expect(status().dataset.saveState).toBe('saved')
  expect(sentText(2)).toBe('two')
})

it('saves the graph and the name on the way out, without asking', async () => {
  await edit('one')
  await act(async () => renameDraft('Renamed ', 'Support'))
  await go('/agents')
  expect(router.state.location.pathname).toBe('/agents')
  expect(setAgent).toHaveBeenCalledOnce()
  expect(setAgent.mock.calls[0][0]).toMatchObject({
    id: 'a1',
    title: 'Renamed',
  })
  expect(sentText(0)).toBe('one')
  expect(dialog()).toBeNull()
})

it('takes along what is still being typed in a note', async () => {
  // The field of an open note writes to the graph when it loses the focus.
  const node = document.createElement('div')
  node.className = 'react-flow__node'
  node.dataset.id = 'Message:m'
  const field = document.createElement('textarea')
  field.addEventListener('blur', () =>
    useGraphStore
      .getState()
      .updateNodeForm('Message:m', { content: [field.value] }),
  )
  node.append(field)
  document.body.append(node)
  await act(async () => editNote('Message:m'))
  field.value = 'half a thought'
  field.focus()
  expect(status().dataset.saveState).toBe('saved')

  await go('/agents')
  expect(router.state.location.pathname).toBe('/agents')
  expect(sentText(0)).toBe('half a thought')
})

it('asks only when that save failed', async () => {
  setAgent.mockRejectedValue(new Error('offline'))
  await edit('one')
  await go('/agents')
  expect(router.state.location.pathname).toBe('/agent/a1')
  expect(dialog()?.textContent).toContain(i18n.t('agent.editor.leave.title'))
  await click('agent.editor.leave.stay')
  await wait(500)
  expect(dialog()).toBeNull()
  expect(
    useGraphStore.getState().getNode('Message:m')?.data.form.content,
  ).toEqual(['one'])

  await go('/agents')
  await click('agent.editor.leave.discard')
  expect(router.state.location.pathname).toBe('/agents')
  expect(useAgentDraft.getState().phase).toBe('saved')
})

it('lets a clean canvas and a sign-in through', async () => {
  await go('/agents')
  expect(router.state.location.pathname).toBe('/agents')
  await go('/agent/a1')
  await edit('one')
  await go(ROUTES.LOGIN)
  expect(router.state.location.pathname).toBe(ROUTES.LOGIN)
  expect(setAgent).not.toHaveBeenCalled()
})

it('sends saves one at a time, so the newest graph is written last', async () => {
  const answers: ((value: unknown) => void)[] = []
  setAgent.mockImplementation(() => new Promise((done) => answers.push(done)))
  await edit('one')
  await click('Save now')
  await edit('two')
  await click('Save now')
  expect(setAgent).toHaveBeenCalledOnce()
  await act(async () => answers[0]({ update_time: flow.update_time + 500 }))
  await wait()
  expect(setAgent).toHaveBeenCalledTimes(2)
  expect(sentText(1)).toBe('two')
  await act(async () => answers[1]({ update_time: flow.update_time + 1000 }))
  await wait()
  expect(status().dataset.saveState).toBe('saved')
})

it('keeps a new name when the next save is faster than the read-back', async () => {
  fetchAgent.mockReturnValue(new Promise(() => {}))
  await act(async () => renameDraft('Help desk', 'Support'))
  await wait(20_000)
  await edit('one')
  await go('/agents')
  expect(router.state.location.pathname).toBe('/agents')
  expect(setAgent.mock.calls.map(([sent]) => sent.title)).toEqual([
    'Help desk',
    'Help desk',
  ])
})

it('stays open and keeps saving when only the read-back fails', async () => {
  fetchAgent.mockRejectedValue(new APIError(502, 'BAD_GATEWAY', 'offline'))
  await edit('one')
  fetchAgent.mockClear()
  await click('Save now')
  await wait()
  expect(fetchAgent).toHaveBeenCalled()
  expect(status().dataset.saveState).toBe('saved')
  await edit('two')
  await go('/agents')
  expect(router.state.location.pathname).toBe('/agents')
  expect(sentText(1)).toBe('two')
})

it('keeps an undo that was made while the save was on its way', async () => {
  await edit('one')
  let answer!: (value: unknown) => void
  setAgent.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
  await wait(20_000)
  await edit('saved')
  await act(async () => answer({ update_time: flow.update_time + 500 }))
  await wait()
  expect(status().dataset.saveState).toBe('unsaved')
  await wait(20_000)
  expect(sentText(1)).toBe('saved')
})

it('keeps what was selected while the save was on its way', async () => {
  const selected = () => useGraphStore.getState().nodes[0].selected
  await edit('one')
  let answer!: (value: unknown) => void
  setAgent.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
  await wait(20_000)
  await act(async () => useGraphStore.getState().selectNodeIds(['Message:m']))
  fetchAgent.mockClear()
  await act(async () => answer({ update_time: flow.update_time + 500 }))
  await wait()
  expect(fetchAgent).not.toHaveBeenCalled()
  expect(status().dataset.saveState).toBe('saved')
  expect(selected()).toBe(true)
})

it('saves the size of a loop when it was resized, not when it grew', async () => {
  const loop = {
    id: 'Loop:l',
    type: 'group',
    position: { x: 0, y: 0 },
    width: 500,
    height: 250,
    // Left over from a resize long ago.
    resizing: false,
    data: { label: 'Loop', name: 'l', form: {} },
  }
  const nodes = [...flow.dsl.graph.nodes, loop]
  const saved = { ...flow, id: 'a2', dsl: { graph: { nodes, edges: [] } } }
  client.setQueryData(agentQueryKeys.detail('a2'), saved)
  await go('/agent/a2')
  const stop = startHistory()
  const width = () => useGraphStore.getState().getNode('Loop:l')?.width
  const setWidth = (width: number, extra = {}) =>
    act(async () =>
      useGraphStore.setState(({ nodes }) => ({
        nodes: nodes.map((node) =>
          node.id === 'Loop:l' ? { ...node, width, ...extra } : node,
        ),
      })),
    )

  await setWidth(560)
  expect(status().dataset.saveState).toBe('saved')

  window.dispatchEvent(new Event('pointerdown'))
  await setWidth(700, { resizing: true })
  await setWidth(700, { resizing: false })
  expect(status().dataset.saveState).toBe('unsaved')
  await wait(20_000)
  expect(setAgent.mock.calls[0][0].dsl.graph.nodes[1].width).toBe(700)
  expect(status().dataset.saveState).toBe('saved')

  // Taking back what is already on the server has to be saved as well.
  await act(async () => void undo())
  expect(width()).toBe(560)
  expect(status().dataset.saveState).toBe('unsaved')
  stop()
})

it('treats a new name as a change, and a blank one as none', async () => {
  await act(async () => renameDraft('', 'Support'))
  expect(status().dataset.saveState).toBe('saved')
  await act(async () => renameDraft('Help desk', 'Support'))
  expect(status().dataset.saveState).toBe('unsaved')
  await wait(20_000)
  expect(setAgent.mock.calls[0][0].title).toBe('Help desk')
  expect(status().dataset.saveState).toBe('saved')

  await edit('one')
  await act(async () => renameDraft('', 'Help desk'))
  await wait(20_000)
  expect(setAgent.mock.calls[1][0].title).toBe('Help desk')
  expect(useAgentDraft.getState().title).toBeUndefined()
})

describe('when another tab put a different canvas in place', () => {
  const variable = (value: string) => ({
    region: { name: 'region', type: 'string', value },
  })
  const nodes = (text: string) => [
    {
      ...flow.dsl.graph.nodes[0],
      data: { label: 'Message', name: 'm', form: { content: [text] } },
    },
  ]
  const canvas = (text: string, region: string) => ({
    ...flow,
    dsl: {
      graph: { nodes: nodes(text), edges: [] },
      variables: variable(region),
      globals: { 'env.region': region },
    },
  })
  const read = async (next: unknown) => {
    fetchAgent.mockResolvedValueOnce(next)
    await act(async () => {
      await client.refetchQueries({ queryKey: agentQueryKeys.detail('a1') })
    })
    await wait()
  }

  it('saves unsaved edits with the variables they were made with', async () => {
    await read(canvas('mine', 'north'))
    await edit('mine, edited')
    await read(canvas('theirs', 'south'))
    await wait(20_000)
    expect(sentText(0)).toBe('mine, edited')
    expect(setAgent.mock.calls[0][0].dsl).toMatchObject({
      variables: variable('north'),
      globals: { 'env.region': 'north' },
    })
  })

  /** Changes whenever the open form of the node has to start over. */
  const form = () => useHistoryState.getState().restored['Message:m']

  it.each(['south', 'north'])(
    'shows it, and neither a step back nor an open form returns to the one before: %s',
    async (region) => {
      await read(canvas('mine', 'north'))
      const stop = startHistory()
      window.dispatchEvent(new Event('pointerdown'))
      await edit('mine, edited')
      await wait(20_000)
      const before = form()
      await read(canvas('theirs', region))
      const content = () =>
        useGraphStore.getState().getNode('Message:m')?.data.form.content
      expect(content()).toEqual(['theirs'])
      expect(form()).not.toBe(before)
      await act(async () => expect(undo()).toBe(false))
      expect(content()).toEqual(['theirs'])
      stop()
    },
  )

  it('keeps the steps and the open form when what comes back is what was saved', async () => {
    await read(canvas('mine', 'north'))
    const stop = startHistory()
    window.dispatchEvent(new Event('pointerdown'))
    // The server knows nothing of a value that is not there, and an edge that
    // was just drawn gets its type when it is read.
    await act(async () => {
      const { addEdge, updateNodeForm } = useGraphStore.getState()
      updateNodeForm('Message:m', {
        content: ['mine, edited'],
        tone: undefined,
      })
      addEdge({
        source: 'Message:m',
        sourceHandle: 'start',
        target: 'Message:m',
        targetHandle: 'end',
      })
    })
    const before = form()
    await wait(20_000)
    const { dsl } = setAgent.mock.lastCall![0]
    await read(JSON.parse(JSON.stringify({ ...flow, dsl })))
    expect(form()).toBe(before)
    // Nor is it another canvas for what the page notes on a node while it is drawn.
    const drawn = { selected: true, measured: { width: 200, height: 80 } }
    const [message] = dsl.graph.nodes
    await read({
      ...flow,
      dsl: {
        ...dsl,
        graph: { ...dsl.graph, nodes: [{ ...message, ...drawn }] },
      },
    })
    expect(form()).toBe(before)
    await act(async () => expect(undo()).toBe(true))
    stop()
  })
})

it('saves the changed draft once with server time and no new detail request', async () => {
  const updatedAt = Date.UTC(2026, 3, 18, 13, 14)
  setAgent.mockResolvedValueOnce({ update_time: updatedAt })
  fetchAgent.mockClear()
  await edit('changed once')
  await wait(20_000)
  expect(useAgentDraft.getState()).toMatchObject({
    phase: 'saved',
    savedAt: updatedAt,
  })
  expect(setAgent).toHaveBeenCalledTimes(1)
  expect(setAgent.mock.calls[0][0]).not.toHaveProperty('autosave')
  expect(client.getQueryData(agentQueryKeys.detail('a1'))).toMatchObject({
    id: 'a1',
    update_time: updatedAt,
    dsl: setAgent.mock.calls[0][0].dsl,
  })
  await wait(60_000)
  expect(fetchAgent).not.toHaveBeenCalled()
  expect(setAgent).toHaveBeenCalledTimes(1)
})

it('keeps the draft dirty if the save has no timestamp', async () => {
  setAgent.mockResolvedValueOnce({})
  await edit('still local')
  await wait(20_000)
  expect(status().dataset.saveState).toBe('failed')
  expect(useAgentDraft.getState().savedAt).toBeUndefined()
  expect(canUnload()).toBe(false)
})
