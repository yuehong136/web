import { act, useState } from 'react'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { APIError } from '@/api/client-types'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { agentQueryKeys } from '@/hooks/use-agent-query'
import { createQueryClient } from '@/lib/query-client'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'
import type { UserInfo } from '@/types/auth'
import type { AgentDsl, AgentFlow } from '@/types/agent'
import { resetCanvasState, useCanvasState } from '../../canvas/canvas-state'
import { useAgentDraft } from '../../draft'
import { startHistory, undo } from '../../history/graph-history'
import { useBuildDslData } from '../../hooks/use-build-dsl'
import { useFetchDataOnMount } from '../../hooks/use-fetch-data'
import { useWatchAgentChange } from '../../hooks/use-watch-agent-change'
import useGraphStore from '../../store'
import { exportDsl } from '../../utils/dsl-bridge'
import { VersionDialog } from '..'

type Offer = { description?: string; action?: { onClick: () => void } }
const { toast } = vi.hoisted(() => ({
  toast: {
    success: vi.fn<(title: string, options?: unknown) => number>(() => 7),
    error: vi.fn<(title: string, options?: unknown) => number>(),
    dismiss: vi.fn(),
  },
}))
vi.mock('@/lib/toast', () => ({ toast }))

const text = (key: string) => i18n.t(`agent.delivery.checkpoint.${key}`)
const KEY = 'PRIVATE_KEY_OF_THE_TOOL'

/** As stored by the server, with what the editor itself would not write. */
function stored(answer: string, region: string): AgentDsl {
  const nodes = [
    {
      id: 'begin',
      type: 'beginNode',
      position: { x: 0, y: 0 },
      data: { label: 'Begin', name: 'begin', form: { mode: 'conversational' } },
    },
    {
      id: 'Message:m',
      type: 'messageNode',
      position: { x: 300, y: 40 },
      data: { label: 'Message', name: 'Reply', form: { content: [answer] } },
    },
    {
      id: 'TavilySearch:t',
      type: 'ragNode',
      position: { x: 300, y: 240 },
      data: { label: 'TavilySearch', name: 'Web', form: { api_key: KEY } },
    },
    {
      id: 'Note:n',
      type: 'noteNode',
      position: { x: 0, y: 400 },
      data: { label: 'Note', name: 'Why', form: { text: 'Keep me' } },
    },
    {
      id: 'QueritSearch:q',
      type: 'ragNode',
      position: { x: 340, y: 420 },
      data: {
        label: 'QueritSearch',
        name: 'News',
        form: {
          api_key: 'querit-private-key',
          site_include: ['docs.example.org'],
        },
      },
    },
  ]
  return {
    graph: {
      nodes,
      edges: [{ id: 'e1', source: 'begin', target: 'Message:m' }],
    },
    components: {
      begin: {
        obj: { component_name: 'Begin', params: { mode: 'conversational' } },
        upstream: [],
        downstream: ['Message:m'],
      },
    },
    history: [['user', 'left from a run']],
    messages: [],
    retrieval: [],
    reference: [],
    globals: { 'sys.query': '', 'env.region': region, 'sys.custom': [1] },
    variables: { region: { name: 'region', type: 'string', value: region } },
    kept_by_the_server: { depth: [1, 2] },
  } as unknown as AgentDsl
}
/** What the old rename left behind. */
const blank = (pipeline = false) =>
  ({
    graph: {
      nodes: pipeline
        ? [
            { id: 'File', data: { label: 'File', name: 'File', form: {} } },
            {
              id: 'Parser:initial',
              data: { label: 'Parser', name: 'Parser_0', form: {} },
            },
          ].map((node) => ({ ...node, position: { x: 0, y: 0 } }))
        : [
            {
              id: 'begin',
              position: { x: 0, y: 0 },
              data: { label: 'Begin', name: 'begin', form: {} },
            },
          ],
      edges: [],
    },
    components: {},
    globals: {},
    variables: {},
  }) as unknown as AgentDsl

type Failure = 'refused' | 'answer lost' | 'offline'
let versions: { id: string; dsl: AgentDsl; release?: boolean }[]
let flow: Record<string, unknown> & { dsl: AgentDsl }
/** Every PUT to the agent, as it left the browser. */
let sent: Record<string, unknown>[]
let fails: (body: Record<string, unknown>) => Failure | undefined
let readable: boolean

const clone = <Value,>(value: Value): Value =>
  JSON.parse(JSON.stringify(value)) as Value
const offline = () =>
  Promise.reject(new APIError(0, 'NETWORK_ERROR', 'offline'))

function serve() {
  vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
    if (!readable) return offline()
    if (path === '/agents/a1') return clone(flow)
    const id = path.split('/versions/')[1]
    if (!id)
      return versions.map((version, index) => ({
        ...clone(version),
        user_canvas_id: 'a1',
        title: `Version ${version.id}`,
        create_time: Date.UTC(2026, 11, 20 - index),
      }))
    const version = versions.find((item) => item.id === id)
    return { ...clone(version), user_canvas_id: 'a1' }
  })
  vi.spyOn(apiClient, 'put').mockImplementation(async (path, body) => {
    expect(path).toBe('/agents/a1')
    const wire = clone(body as Record<string, unknown>)
    sent.push(wire)
    const failure = fails(wire)
    if (failure === 'refused') throw new APIError(403, 'DENIED', 'forbidden')
    if (failure === 'offline') return offline()
    const dsl = (
      typeof wire.dsl === 'string' ? JSON.parse(wire.dsl) : wire.dsl
    ) as AgentDsl
    flow = {
      ...flow,
      ...(wire.title ? { title: wire.title } : {}),
      dsl,
      update_time: 1234 + sent.length,
    }
    versions = [{ id: `v${versions.length + 1}`, dsl }, ...versions]
    return failure === 'answer lost'
      ? offline()
      : { update_time: flow.update_time }
  })
}

let client: QueryClient
let router: ReturnType<typeof createMemoryRouter>
let nativeDialog: ReturnType<typeof stubNativeDialog>
const view = createReactHarness()
const closed = vi.fn()
const settled = vi.fn()

function Editor() {
  const { flowDetail, hydrated } = useFetchDataOnMount()
  useWatchAgentChange(hydrated)
  const { buildDslData } = useBuildDslData()
  const [dialog, setDialog] = useState(false)
  const pipeline = flowDetail?.canvas_category === 'dataflow_canvas'
  if (!dialog || !flowDetail)
    return <button onClick={() => setDialog(true)}>History</button>
  return (
    <VersionDialog
      initialTab="history"
      canvasId="a1"
      title="Support"
      ownerId={flowDetail.user_id as string}
      canvasCategory={flowDetail.canvas_category}
      pipeline={pipeline}
      draft={buildDslData}
      hideModal={() => {
        closed()
        setDialog(false)
      }}
      onRestored={settled}
      onPublish={vi.fn()}
      onOpenExplore={vi.fn()}
      onOpenWebhook={vi.fn()}
    />
  )
}

const settle = async () => {
  // Idle twice in a row: an answer starts the next request a moment later.
  for (let idle = 0; idle < 2;) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30))
    })
    idle = client.isFetching() ? 0 : idle + 1
  }
}
const dialog = () => document.querySelector('[role="alertdialog"]')
const button = (label: string, scope: ParentNode = document) =>
  [...scope.querySelectorAll('button')].find(
    (item) => item.textContent === label,
  )
const click = async (item?: HTMLElement | null) => {
  expect(item).toBeTruthy()
  await act(async () => item!.click())
  await settle()
}
const pick = (id: string) =>
  click(
    [...document.querySelectorAll<HTMLElement>('ol button')].find((item) =>
      item.textContent!.includes(`Version ${id}`),
    ),
  )
const answer = () =>
  (
    useGraphStore.getState().getNode('Message:m')?.data.form as {
      content: string[]
    }
  )?.content[0]
const edit = (value: string) =>
  act(async () =>
    useGraphStore.getState().updateNodeForm('Message:m', { content: [value] }),
  )
const detail = () =>
  client.getQueryData<AgentFlow>(agentQueryKeys.detail('a1'))!
const offer = () => toast.success.mock.lastCall![1] as Offer
const takeBack = async () => {
  await act(async () => offer().action!.onClick())
  await settle()
}
const sentDsl = (call: number) => {
  const { dsl } = sent.at(call)!
  return (typeof dsl === 'string' ? JSON.parse(dsl) : dsl) as AgentDsl
}

async function start(at = '/agent/a1') {
  router = createMemoryRouter(
    [
      { path: '/agent/:id', element: <Editor /> },
      { path: '/agents', element: null },
    ],
    { initialEntries: [at] },
  )
  await view.render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  await settle()
}
async function openHistory() {
  await click(button('History'))
}
/** Up to the confirmation. */
async function ask(id = 'v1') {
  await openHistory()
  await pick(id)
  await click(button(text('restore')))
  expect(dialog()?.textContent).toContain(`Version ${id}`)
}
const confirm = (label = text('restore')) => click(button(label, dialog()!))

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  Element.prototype.scrollIntoView = vi.fn()
  nativeDialog = stubNativeDialog()
  await setProductLanguage('en-US')
  client = createQueryClient()
  sent = []
  fails = () => undefined
  readable = true
  versions = [
    { id: 'v2', dsl: stored('new', 'north') },
    { id: 'v1', dsl: stored('old', 'south') },
  ]
  flow = {
    id: 'a1',
    title: 'Support',
    user_id: 'me',
    update_time: 1200,
    canvas_type: 'agent',
    canvas_category: 'agent_canvas',
    dsl: versions[0].dsl,
  }
  serve()
})
afterEach(async () => {
  await view.cleanup()
  router.dispose()
  resetCanvasState()
  client.clear()
  nativeDialog.restore()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it('puts a version back exactly as the server stored it', async () => {
  const version = clone(versions[1].dsl)
  await start()
  await ask()
  expect(sent).toEqual([])
  expect(document.body.textContent).not.toContain(KEY)
  await confirm()

  // Nothing else is sent: name, access and release stay with the server.
  expect(sent).toEqual([{ dsl: version }])
  expect(JSON.stringify(sent[0])).toContain(KEY)
  expect(JSON.stringify(sent[0])).toContain('querit-private-key')
  expect(document.body.textContent).not.toContain('querit-private-key')
  const exported = JSON.stringify(exportDsl(sentDsl(0)))
  expect(exported).not.toContain('querit-private-key')
  expect(exported).toContain('docs.example.org')
  expect(sentDsl(0)).toEqual(version)
  expect(answer()).toBe('old')
  expect(useGraphStore.getState().getNode('Note:n')?.position).toEqual({
    x: 0,
    y: 400,
  })
  expect(detail().dsl.variables).toEqual(version.variables)
  expect(detail().title).toBe('Support')
  expect(useAgentDraft.getState()).toMatchObject({
    phase: 'saved',
    replaced: 1,
  })
  expect(closed).toHaveBeenCalledOnce()
  expect(settled.mock.calls).toEqual([[true]])
  expect(document.body.textContent).not.toContain(KEY)
})

it('keeps unsaved edits as a version first, and brings them back with one undo', async () => {
  await start()
  const stop = startHistory()
  await edit('half done')
  await ask()
  await confirm()
  expect(sent).toHaveLength(2)
  expect(sent[0].title).toBe('Support')
  expect(
    (sentDsl(0).graph!.nodes[1].data.form as { content: string[] }).content,
  ).toEqual(['half done'])
  expect(sentDsl(0).variables).toEqual(stored('', 'north').variables)
  expect(answer()).toBe('old')

  // The steps before belong to another canvas, with other variables.
  await act(async () => expect(undo()).toBe(false))
  expect(answer()).toBe('old')

  await takeBack()
  expect(sent).toHaveLength(3)
  expect(sent[2]).toEqual({ dsl: sentDsl(0) })
  expect(answer()).toBe('half done')
  expect(detail().dsl.variables).toEqual(stored('', 'north').variables)
  expect(toast.success).toHaveBeenLastCalledWith(text('restoreUndone'))
  expect(settled.mock.calls).toEqual([[true], [true]])
  stop()
})

it('keeps what was changed after restoring when that is undone', async () => {
  await start()
  await ask()
  await confirm()
  await edit('changed again')
  await takeBack()
  expect(
    sent.map((_, call) => {
      const [, message] = sentDsl(call).graph!.nodes
      return (message.data.form as { content: string[] }).content[0]
    }),
  ).toEqual(['old', 'changed again', 'new'])
  expect(answer()).toBe('new')
})

it('keeps an edit made while the canvas is being replaced', async () => {
  await start()
  await ask()
  await confirm()
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  const put = vi.mocked(apiClient.put).getMockImplementation()!
  vi.mocked(apiClient.put).mockImplementationOnce(async (...args) => {
    const result = (await put(...args)) as unknown
    await held
    return result
  })
  await takeBack()
  await edit('typed meanwhile')
  await act(async () => release())
  await settle()
  const contents = versions.map(({ dsl }) => {
    const [, message] = dsl.graph!.nodes
    return [
      (message.data.form as { content: string[] }).content[0],
      (dsl.variables!.region as { value: string }).value,
    ]
  })
  // Each with the variables that go with it.
  expect(contents.slice(0, 3)).toEqual([
    ['new', 'north'],
    ['typed meanwhile', 'south'],
    ['new', 'north'],
  ])
  expect(answer()).toBe('new')
})

describe('the options of the Share dialog', () => {
  const key = 'sys.widget_settings'
  const options = { embedType: 'widget', widgetTitle: 'Ask us' }
  const withOptions = (dsl: AgentDsl, value: unknown): AgentDsl => ({
    ...dsl,
    globals: { ...dsl.globals, [key]: value },
  })

  it('stay as they are now, there and back', async () => {
    flow.dsl = withOptions(flow.dsl, options)
    const version = clone(versions[1].dsl)
    await start()
    await ask()
    await confirm()
    // All else is what the server stored.
    expect(sentDsl(0)).toEqual(withOptions(version, options))
    expect(detail().dsl.globals[key]).toEqual(options)
    expect(answer()).toBe('old')

    // Saved once more before the way back is taken.
    const newer = { ...options, widgetTitle: 'Need a hand?' }
    flow.dsl = withOptions(flow.dsl, newer)
    await takeBack()
    expect(answer()).toBe('new')
    expect(sentDsl(1).globals[key]).toEqual(newer)
  })

  it('do not come back from a version when there are none now', async () => {
    versions[1].dsl = withOptions(versions[1].dsl, options)
    await start()
    await ask()
    await confirm()
    expect(sentDsl(0)).toEqual(stored('old', 'south'))
  })

  it('leave a version from before there were globals able to run', async () => {
    flow.dsl = withOptions(flow.dsl, options)
    versions[1].dsl = {
      ...versions[1].dsl,
      globals: undefined,
    } as unknown as AgentDsl
    await start()
    await ask()
    await confirm()
    expect(sentDsl(0).globals).toMatchObject({
      'sys.query': '',
      'sys.conversation_turns': 0,
      [key]: options,
    })
  })
})

describe('when a step fails', () => {
  it('replaces nothing while the current canvas is not in the history', async () => {
    await start()
    await edit('half done')
    await ask()
    fails = () => 'offline'
    await confirm()
    expect(sent).toHaveLength(1)
    expect(sent[0].title).toBe('Support')
    expect(dialog()!.querySelector('[role=alert]')!.textContent).toBe(
      text('restoreKeepFailed'),
    )
    expect(answer()).toBe('half done')
    expect(settled.mock.calls).toEqual([[false]])

    fails = () => undefined
    await confirm(i18n.t('common.retry'))
    expect(dialog()).toBeNull()
    expect(answer()).toBe('old')
  })

  it('leaves the canvas alone when the server refuses, and can be repeated', async () => {
    await start()
    await ask()
    fails = () => 'refused'
    await confirm()
    expect(dialog()!.querySelector('[role=alert]')!.textContent).toBe(
      text('restoreFailed'),
    )
    expect(answer()).toBe('new')
    expect(detail().dsl.variables).toEqual(stored('', 'north').variables)
    expect(useAgentDraft.getState().phase).toBe('saved')
    expect(toast.success).not.toHaveBeenCalled()

    fails = () => undefined
    await confirm(i18n.t('common.retry'))
    expect(answer()).toBe('old')
    await takeBack()
    expect(answer()).toBe('new')
  })

  it('leads back to what another tab saved before the next try', async () => {
    await start()
    await ask()
    fails = () => 'refused'
    await confirm()
    fails = () => undefined
    flow = { ...flow, dsl: stored('from the other tab', 'west') }
    await confirm(i18n.t('common.retry'))
    expect(answer()).toBe('old')
    await takeBack()
    expect(answer()).toBe('from the other tab')
    expect(sentDsl(-1)).toEqual(stored('from the other tab', 'west'))
  })

  it('does not ask twice for what the server did without its answer arriving', async () => {
    await start()
    await ask()
    fails = () => 'answer lost'
    await confirm()
    expect(sent).toHaveLength(1)
    expect(dialog()).toBeNull()
    expect(answer()).toBe('old')
    expect(useAgentDraft.getState().savedAt).toBe(flow.update_time)
  })

  it('knows a version of an older product by the names the server gives it', async () => {
    const legacy = (name: string, type: string) => {
      const id = `${name}:s`
      const dsl = stored('old', 'south')
      dsl.graph!.nodes.push({
        id,
        type,
        position: { x: 600, y: 0 },
        data: { label: name, name: 'Cut', form: {} },
      } as never)
      dsl.components[id] = {
        obj: { component_name: name, params: {} },
        upstream: [],
        downstream: [],
      }
      return dsl
    }
    versions[1].dsl = legacy('Splitter', 'splitterNode')
    await start()
    await ask()
    fails = () => {
      // The server renames while it saves.
      queueMicrotask(() => {
        flow = { ...flow, dsl: legacy('TokenChunker', 'chunkerNode') }
      })
      return 'answer lost'
    }
    await confirm()
    expect(sent).toHaveLength(1)
    expect(sentDsl(0).components).toHaveProperty('Splitter:s')
    expect(dialog()).toBeNull()
    expect(answer()).toBe('old')
  })

  it('says so when the server cannot be asked, and still finds the way back', async () => {
    await start()
    await ask()
    fails = () => {
      readable = false
      return 'answer lost'
    }
    await confirm()
    expect(dialog()!.querySelector('[role=alert]')!.textContent).toBe(
      text('restoreUnanswered'),
    )
    fails = () => undefined
    readable = true
    await confirm(i18n.t('common.retry'))
    expect(answer()).toBe('old')
    await takeBack()
    expect(answer()).toBe('new')
  })

  it('offers to repeat an undo that failed', async () => {
    await start()
    await ask()
    await confirm()
    fails = () => 'refused'
    await takeBack()
    expect(answer()).toBe('old')
    expect(toast.error.mock.lastCall![0]).toBe(text('restoreUndoFailed'))
    expect(settled).toHaveBeenLastCalledWith(false)
    fails = () => undefined
    const again = toast.error.mock.lastCall![1] as Offer
    await act(async () => again.action!.onClick())
    await settle()
    expect(answer()).toBe('new')
  })
})

it.each([
  [undefined, 'success', 'restoreUndone'],
  ['refused', 'error', 'restoreUndoFailed'],
] as const)(
  'tells how an undo ended after the canvas was left: %s',
  async (failure, kind, message) => {
    await start()
    await ask()
    await confirm()
    const put = vi.mocked(apiClient.put).getMockImplementation()!
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    vi.mocked(apiClient.put).mockImplementationOnce(async (...args) => {
      await held
      return put(...args)
    })
    fails = () => failure
    await takeBack()
    await act(async () => void router.navigate('/agents'))
    toast.success.mockClear()
    await act(async () => release())
    await settle()
    expect(toast[kind].mock.lastCall?.[0]).toBe(text(message))
  },
)

it('waits for the save under way and sends one request for two clicks', async () => {
  await start()
  const put = vi.mocked(apiClient.put).getMockImplementation()!
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  vi.mocked(apiClient.put).mockImplementationOnce(async (...args) => {
    await held
    return put(...args)
  })
  await edit('being saved')
  await ask()
  const restore = button(text('restore'), dialog()!)!
  await act(async () => {
    restore.click()
    restore.click()
  })
  await settle()
  expect(button(text('restoring'), dialog()!)?.disabled).toBe(true)
  expect(sent).toEqual([])
  await act(async () => release())
  await settle()
  expect(sent.map((body) => 'title' in body)).toEqual([true, false])
  expect(answer()).toBe('old')
})

it('takes the offer back when the canvas is closed, locked or run', async () => {
  await start()
  await ask()
  await confirm()
  expect(offer().description).toBe(text('restoreKept'))
  expect(toast.dismiss).not.toHaveBeenCalled()
  await act(async () => useCanvasState.setState({ held: 'locked' }))
  expect(toast.dismiss).toHaveBeenCalledWith(7)

  await act(async () => useCanvasState.setState({ held: undefined }))
  await openHistory()
  await pick('v2')
  await click(button(text('restore')))
  await confirm()
  toast.dismiss.mockClear()
  await act(async () => void router.navigate('/agents'))
  expect(toast.dismiss).toHaveBeenCalledWith(7)
})

it.each([
  ['draft', {}],
  ['published', { release: true }],
  ['webhook', { mode: 'Webhook', release: true }],
] as const)('says what happens to others: %s', async (audience, own) => {
  if ('mode' in own)
    Object.assign(versions[1].dsl.graph!.nodes[0].data.form as object, {
      mode: own.mode,
    })
  versions[1].release = 'release' in own
  await start()
  await ask()
  expect(dialog()!.textContent).toContain(text(`restoreHint.${audience}`))
})

it('restores a pipeline, which is neither published nor copied', async () => {
  const file = {
    id: 'File',
    type: 'beginNode',
    position: { x: 0, y: 0 },
    data: { label: 'File', name: 'File', form: {} },
  }
  const parser = {
    ...file,
    id: 'Parser:p',
    type: 'parserNode',
    data: { label: 'Parser', name: 'PDF', form: { setups: [] } },
  }
  const pipeline = {
    ...stored('', 'south'),
    graph: {
      nodes: [file, parser],
      edges: [{ id: 'e', source: 'File', target: 'Parser:p' }],
    },
  } as unknown as AgentDsl
  versions = [
    { id: 'v3', dsl: blank(true) },
    { id: 'v2', dsl: blank(true) },
    { id: 'v1', dsl: pipeline },
  ]
  flow = {
    ...flow,
    dsl: versions[0].dsl,
    canvas_type: 'pipeline',
    canvas_category: 'dataflow_canvas',
  }
  await start()
  await openHistory()
  expect(document.querySelector('[role=tab]')).toBeNull()
  expect(button(text('copy'))).toBeUndefined()
  // The newest version that has something on it.
  expect(
    document.querySelector('[aria-pressed="true"]')!.textContent,
  ).toContain('Version v1')
  expect(document.body.textContent).toContain(text('foundLost'))
  await click(button(text('restore')))
  expect(dialog()!.textContent).toContain(text('restoreHint.pipeline'))
  await confirm()
  expect(sent).toEqual([{ dsl: pipeline }])
  expect(useGraphStore.getState().getNode('Parser:p')?.data.name).toBe('PDF')

  await takeBack()
  expect(sent[1]).toEqual({ dsl: blank(true) })
  expect(useGraphStore.getState().nodes.map(({ id }) => id)).toEqual([
    'File',
    'Parser:initial',
  ])
})

it('restores a revision beyond the first sixty changes from the unpaged history', async () => {
  const archived = stored('early', 'west')
  versions.push(
    ...Array.from({ length: 60 }, (_, i) => ({
      id: 'item-' + i,
      dsl: stored('edit ' + i, 'north'),
    })),
    { id: 'first', dsl: archived },
  )
  await start()
  await ask('first')
  await confirm()
  expect(sentDsl(0)).toEqual(archived)
  expect(answer()).toBe('early')
})

it('opens on the newest version with content when the canvas was lost', async () => {
  versions = [
    { id: 'v4', dsl: blank() },
    { id: 'v3', dsl: { ...blank(), graph: { nodes: [], edges: [] } } },
    { id: 'v2', dsl: stored('lost', 'north') },
    { id: 'v1', dsl: stored('old', 'south') },
  ]
  flow = { ...flow, dsl: versions[0].dsl }
  await start()
  await openHistory()
  await click(button(text('restore')))
  await confirm()
  expect(sentDsl(0)).toEqual(versions.at(-2)!.dsl)
  expect(answer()).toBe('lost')

  // An empty one is no version to go back to, whether it can be drawn or not.
  await openHistory()
  for (const id of ['v4', 'v3']) {
    await pick(id)
    expect(document.body.textContent).toContain(text('notRestorable.empty'))
    expect(button(text('restore'))).toBeUndefined()
  }
})

it('says why a version cannot be put back', async () => {
  versions.push({
    id: 'v0',
    dsl: {
      ...stored('', ''),
      graph: { nodes: [{ id: 'x' }], edges: [] },
    } as unknown as AgentDsl,
  })
  await start()
  await openHistory()
  // The draft itself.
  expect(document.body.textContent).toContain(text('notRestorable.same'))
  expect(button(text('restore'))).toBeUndefined()
  await pick('v0')
  expect(document.body.textContent).toContain(text('unavailable'))
  expect(button(text('restore'))).toBeUndefined()

  await pick('v1')
  expect(button(text('restore'))).toBeDefined()
  for (const held of ['locked', 'running'] as const) {
    await act(async () => useCanvasState.setState({ held }))
    expect(document.body.textContent).toContain(text(`notRestorable.${held}`))
    expect(button(text('restore'))).toBeUndefined()
  }
})

it('leaves the agent of somebody else alone', async () => {
  const user = useAuthStore.getState().user
  useAuthStore.setState({ user: { id: 'you' } as UserInfo })
  await start()
  await openHistory()
  await pick('v1')
  expect(document.body.textContent).toContain(text('notRestorable.foreign'))
  expect(button(text('restore'))).toBeUndefined()
  expect(button(text('copy'))).toBeDefined()
  await act(async () => useAuthStore.setState({ user }))
})

it('offers the newest version while the canvas has unsaved edits', async () => {
  await start()
  await edit('half done')
  await openHistory()
  expect(button(text('restore'))).toBeDefined()
})
