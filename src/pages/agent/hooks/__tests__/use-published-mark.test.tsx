import { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { agentQueryKeys } from '@/hooks/use-agent-query'
import type { AgentDsl, SetAgentPayload } from '@/types/agent'
import { adaptAgentFlow, adaptAgentVersionSummaries } from '../../adapters'
import { resetCanvasState } from '../../canvas/canvas-state'
import { PublicationState } from '../../components/publication-state'
import { serializeGraphToDsl } from '../../operators'
import useGraphStore from '../../store'
import type { IGraph } from '../../types'
import { replaceCanvas } from '../../version-dialog/restore'
import { useFetchDataOnMount } from '../use-fetch-data'
import { useSaveGraph } from '../use-save-graph'
import { useWatchAgentChange } from '../use-watch-agent-change'

const { setAgent, fetchAgent, fetchVersions, put } = vi.hoisted(() => ({
  put: vi.fn(),
  setAgent: vi.fn(),
  fetchAgent: vi.fn(),
  fetchVersions: vi.fn(),
}))
vi.mock('@/api/agent', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/agent')>()
  return {
    ...actual,
    agentAPI: { ...actual.agentAPI, setAgent, fetchAgent, fetchVersions },
  }
})

vi.mock('@/api/agent-restore', () => ({ replaceAgentDsl: put }))

const PUBLISHED_AT = Date.UTC(2026, 0, 1)
const wire = <T,>(value: T) => JSON.parse(JSON.stringify(value)) as T
const publishedDsl = (text = 'Hello') => {
  const graph = {
    nodes: [
      {
        id: 'begin',
        type: 'beginNode',
        position: { x: 0, y: 0 },
        data: { label: 'Begin', name: 'Begin', form: {} },
      },
      {
        id: 'Message:m',
        type: 'messageNode',
        position: { x: 300, y: 0 },
        data: { label: 'Message', name: 'm', form: { content: [text] } },
      },
    ],
    edges: [
      {
        id: 'e1',
        source: 'begin',
        target: 'Message:m',
        sourceHandle: 'start',
        targetHandle: 'end',
      },
    ],
  }
  const dsl = { graph, globals: { 'env.tone': 'warm' } } as unknown as AgentDsl
  // The way it was published: read into the editor and sent from there.
  return wire(
    serializeGraphToDsl({
      graph: adaptAgentFlow({ id: 'a1', dsl }).dsl.graph as IGraph,
      baseDsl: dsl,
    }),
  )
}

let client: QueryClient
/** What the server holds; every save takes its published mark. */
let server: { dsl: AgentDsl; release: boolean }
let answer: () => void
const view = createReactHarness()

function Editor() {
  const { flowDetail, hydrated } = useFetchDataOnMount()
  useWatchAgentChange(hydrated)
  const { saveGraph } = useSaveGraph('a1', false)
  return (
    <>
      {flowDetail && <PublicationState flow={flowDetail} />}
      <button type="button" onClick={() => void saveGraph('Support')}>
        Save
      </button>
    </>
  )
}
const render = async () => {
  await view.render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/agent/a1']}>
        <Routes>
          <Route path="/agent/:id" element={<Editor />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await settle()
}
const state = () =>
  document.querySelector<HTMLElement>('[data-publication]')?.dataset.publication
const settle = () => act(async () => new Promise((done) => setTimeout(done)))
const startSave = async () => {
  await act(async () => document.querySelector('button')!.click())
}
const save = async () => {
  await startSave()
  await act(async () => answer())
  await settle()
}
const write = (text: string) =>
  act(async () =>
    useGraphStore.getState().updateNodeForm('Message:m', { content: [text] }),
  )
const versions = (
  ...items: { release: boolean; at: number; dsl: AgentDsl }[]
) =>
  client.setQueryData(
    agentQueryKeys.versions('a1'),
    adaptAgentVersionSummaries(
      items.map(({ release, at, dsl }) => ({
        id: `v-${at}`,
        release,
        update_time: at,
        dsl,
      })),
    ),
  )

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  server = { dsl: publishedDsl(), release: true }
  setAgent.mockReset()
  setAgent.mockImplementation(
    (sent: SetAgentPayload) =>
      new Promise((done) => {
        answer = () => {
          server = { dsl: wire(sent.dsl as AgentDsl), release: false }
          done({ update_time: 1234 })
        }
      }),
  )
  fetchAgent.mockReset()
  fetchAgent.mockImplementation(async () => ({
    id: 'a1',
    title: 'Support',
    update_time: 1,
    last_publish_time: PUBLISHED_AT,
    ...wire(server),
  }))
  fetchVersions.mockReset()
  put.mockReset()
  put.mockImplementation(async (_id: string, dsl: AgentDsl) => {
    server = { dsl: wire(dsl), release: false }
    return { update_time: 1234 }
  })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})
afterEach(async () => {
  await view.cleanup()
  resetCanvasState()
  client.clear()
  vi.unstubAllGlobals()
})

it('stays published through the save that a run makes', async () => {
  await render()
  expect(state()).toBe('live')

  await startSave()
  expect(state()).toBe('live')
  await act(async () => answer())
  await settle()
  expect(server.release).toBe(false)
  expect(fetchAgent).toHaveBeenCalledTimes(2)
  expect(state()).toBe('live')
})

it('has changes to publish until the draft is the published version again', async () => {
  await render()
  await write('Good morning')
  expect(state()).toBe('changed')
  await startSave()
  expect(state()).toBe('changed')
  await act(async () => answer())
  await settle()
  expect(state()).toBe('changed')

  await write('Hello')
  expect(state()).toBe('changed')
  await save()
  expect(state()).toBe('live')
})

it('reads it from the versions the page has, without asking for them', async () => {
  server.release = false
  const same = { release: false, at: PUBLISHED_AT + 1, dsl: publishedDsl() }
  versions(same, { release: true, at: PUBLISHED_AT, dsl: publishedDsl() })
  await render()
  await settle()
  expect(state()).toBe('live')
  expect(fetchVersions).not.toHaveBeenCalled()

  // Another version was published since the list was read.
  versions(same, { release: true, at: PUBLISHED_AT - 1, dsl: publishedDsl() })
  await settle()
  expect(state()).toBe('changed')

  versions(same, { release: true, at: PUBLISHED_AT, dsl: publishedDsl('Hi') })
  await settle()
  expect(state()).toBe('changed')
})

it('does not claim it without a published version to compare with', async () => {
  server.release = false
  await render()
  await settle()
  expect(state()).toBe('changed')
  expect(fetchVersions).not.toHaveBeenCalled()
})

it('has changes to publish after another version was restored, until the published one is', async () => {
  const restore = async (dsl: AgentDsl) => {
    await act(async () =>
      replaceCanvas({
        client,
        canvasId: 'a1',
        save: async () => true,
        dsl,
      }),
    )
    await settle()
  }
  await render()
  expect(state()).toBe('live')

  await restore(publishedDsl('An earlier text'))
  expect(put).toHaveBeenCalledTimes(1)
  expect(state()).toBe('changed')

  await restore(publishedDsl())
  expect(put).toHaveBeenCalledTimes(2)
  expect(state()).toBe('live')
})
