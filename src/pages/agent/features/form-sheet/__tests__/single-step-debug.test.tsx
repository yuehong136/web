import { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { agentQueryKeys } from '@/hooks/agent-query-keys'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { resetDraft, savedGraph } from '../../../draft'
import useGraphStore from '../../../store'
import type { RAGFlowNodeType } from '../../../types'
import { SingleStepDebugSheet } from '../components/single-step-debug-sheet'

const api = vi.hoisted(() => ({
  setAgent: vi.fn(),
  inputForm: vi.fn(),
  debugSingle: vi.fn(),
}))
vi.mock('@/api/agent', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/agent')>()
  return { ...actual, agentAPI: { ...actual.agentAPI, ...api } }
})

const NODE = 'Message:m'
const flow = { id: 'a1', title: 'Support', dsl: {} }
let client: QueryClient
const view = createReactHarness()

/** What the server has stored, which is what it runs. */
let server: string
const calls: string[] = []

const show = (open: boolean, componentId = NODE) =>
  view.render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/agent/a1']}>
        <Routes>
          <Route
            path="/agent/:id"
            element={
              <SingleStepDebugSheet
                open={open}
                canvasId="a1"
                componentId={componentId}
                onClose={() => {}}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
const settle = () =>
  act(
    async () => void (await new Promise((resolve) => setTimeout(resolve, 20))),
  )
const edit = (text: string) =>
  act(async () =>
    useGraphStore.getState().updateNodeForm(NODE, { content: [text] }),
  )
const field = () => document.querySelector<HTMLInputElement>('input')
const fill = (value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(field(), value)
    field()!.dispatchEvent(new Event('input', { bubbles: true }))
  })
const run = async () => {
  await act(async () =>
    document.querySelector<HTMLButtonElement>('button[type="submit"]')!.click(),
  )
  await settle()
}
const alert = () => document.querySelector('[role="alert"]')?.textContent

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  server = 'saved'
  calls.length = 0
  api.setAgent.mockReset().mockImplementation(async (sent) => {
    server = sent.dsl.graph.nodes[0].data.form.content[0]
    calls.push(`save ${server}`)
    return { ...flow, ...sent }
  })
  api.inputForm.mockReset().mockImplementation(async () => {
    calls.push(`inputs of ${server}`)
    return Object.fromEntries(
      [...server.matchAll(/{(\w+)}/g), ['', 'query']].map(([, key]) => [
        key,
        { name: key, type: 'line' },
      ]),
    )
  })
  api.debugSingle.mockReset().mockImplementation(async () => {
    calls.push(`run ${server}`)
    return { result: server }
  })
  client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  })
  client.setQueryData(agentQueryKeys.detail('a1'), flow)
  useGraphStore.setState({
    ...useGraphStore.getInitialState(),
    nodes: [
      {
        id: NODE,
        type: 'messageNode',
        position: { x: 0, y: 0 },
        data: { label: 'Message', name: 'm', form: { content: ['saved'] } },
      },
    ] as unknown as RAGFlowNodeType[],
  })
  const { nodes, edges } = useGraphStore.getState()
  savedGraph.current = { id: 'a1', nodes, edges }
})
afterEach(async () => {
  await view.cleanup()
  resetDraft()
  client.clear()
  useGraphStore.setState(useGraphStore.getInitialState())
  vi.unstubAllGlobals()
})

it('saves an edited node before it reads its inputs, and before every run', async () => {
  await edit('one')
  await show(true)
  await settle()
  expect(calls).toEqual(['save one', 'inputs of one'])

  await fill('hello')
  await edit('two')
  await run()
  expect(calls.slice(2)).toEqual(['save two', 'inputs of two', 'run two'])
  expect(api.debugSingle.mock.calls[0][0]).toMatchObject({
    component_id: NODE,
    inputs: { query: { value: 'hello' } },
  })

  // Nothing changed since: the run goes out at once.
  await run()
  expect(calls.slice(5)).toEqual(['run two'])
})

it('does not save a canvas the server already has', async () => {
  await show(true)
  await settle()
  await fill('hello')
  await run()
  expect(calls).toEqual(['inputs of saved', 'run saved'])
})

it('reads the inputs again each time it opens', async () => {
  await show(true)
  await settle()
  await show(false)
  await edit('one')
  await show(true)
  await settle()
  expect(calls).toEqual(['inputs of saved', 'save one', 'inputs of one'])
})

it('says so and does not run when the canvas cannot be saved', async () => {
  await show(true)
  await settle()
  await fill('hello')
  await edit('two')
  api.setAgent.mockRejectedValueOnce(new Error('offline'))
  await run()
  expect(api.debugSingle).not.toHaveBeenCalled()
  expect(alert()).toBe(i18n.t('flow.notSavedBeforeRun'))
  expect(field()?.value).toBe('hello')

  await run()
  expect(alert()).toBeUndefined()
  expect(calls.at(-1)).toBe('run two')
})

it('offers to try again when the canvas cannot be saved on opening', async () => {
  await edit('one')
  api.setAgent.mockRejectedValueOnce(new Error('offline'))
  await show(true)
  await settle()
  expect(alert()).toContain(i18n.t('flow.saveBeforeDebugFailed'))
  expect(api.inputForm).not.toHaveBeenCalled()

  await act(async () =>
    document.querySelector<HTMLButtonElement>('[role="alert"] button')!.click(),
  )
  await settle()
  expect(calls).toEqual(['save one', 'inputs of one'])
  expect(field()).not.toBeNull()
})

it('asks to check the inputs when the edit changed them, keeping what was typed', async () => {
  await show(true)
  await settle()
  await fill('hello')
  await edit('{topic}')
  await run()
  expect(api.debugSingle).not.toHaveBeenCalled()
  expect(alert()).toBe(i18n.t('flow.inputsChangedBeforeRun'))
  const values = [...document.querySelectorAll('input')].map(
    ({ value }) => value,
  )
  expect(values.toSorted()).toEqual(['', 'hello'])
})

it('does not run, or blame the next node, once the panel moved on while saving', async () => {
  for (const outcome of ['stored', 'failed']) {
    await show(true)
    await settle()
    await fill('hello')
    await edit(outcome)
    let finish!: () => void
    api.setAgent.mockImplementationOnce(async (sent) => {
      await new Promise<void>((resolve) => (finish = resolve))
      if (outcome === 'failed') throw new Error('offline')
      return { ...flow, ...sent }
    })
    await run()
    await show(true, 'Message:n')
    await act(async () => finish())
    await settle()
    expect(api.debugSingle).not.toHaveBeenCalled()
    expect(alert()).toBeUndefined()
    await show(false)
  }
})
