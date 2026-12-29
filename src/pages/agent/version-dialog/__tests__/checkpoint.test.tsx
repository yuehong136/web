import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import * as downloads from '@/lib/download'
import { importDsl, exportDsl } from '../../utils/dsl-bridge'
import { agentAPI } from '@/api/agent'
import { changeLanguage } from '@/locales/i18n'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import type { AgentDsl, AgentFlow, AgentGraph } from '@/types/agent'
import { adaptAgentVersionSummaries } from '../../adapters/version'
import { compareSnapshots } from '../compare'
import {
  readSnapshot,
  readVersion,
  privateCopy,
  isAgentSnapshot,
} from '../snapshot'
import { VersionDialog } from '..'

const secret = 'UNTRUSTED_PRIVATE_VALUE'

function graph(): AgentGraph {
  return {
    nodes: [
      {
        id: 'begin',
        position: { x: 0, y: 50 },
        data: { name: 'Question', label: 'Begin', form: {} },
      },
      {
        id: 'agent',
        position: { x: 250, y: 50 },
        data: {
          name: 'Draft answer',
          label: 'Agent',
          form: {
            temperature: 0.2,
            max_tokens: 900,
            prompts: [{ role: 'user', content: 'Initial prompt' }],
          },
        },
      },
      {
        id: 'reply',
        position: { x: 460, y: 50 },
        data: {
          name: 'Reply',
          label: 'Message',
          form: { content: ['Initial response'] },
        },
      },
    ],
    edges: [
      { id: 'xy1', source: 'begin', target: 'agent' },
      { id: 'xy2', source: 'agent', target: 'reply' },
    ],
  }
}

function dsl(value = graph()): AgentDsl {
  return {
    graph: value,
    components: {},
    history: [],
    globals: {},
    messages: [],
    retrieval: [],
    reference: [],
  }
}

function version(id: string) {
  return {
    id,
    user_canvas_id: 'canvas',
    dsl: dsl(),
    title: 'History',
    description: '',
    canvas_type: 'agent',
    create_time: 100,
    update_time: 100,
    user_id: 'owner',
    permission: 'me',
  }
}

it('requires an addressable version of this canvas and complete graph data', () => {
  expect(adaptAgentVersionSummaries([{ id: '' }])[0]?.id).toBe('')
  expect(readVersion(version('v1'), 'canvas', 'v2')).toBeNull()
  expect(readVersion(version('v1'), 'other', 'v1')).toBeNull()
  expect(readVersion(version('v1'), 'canvas', 'v1', true)).toBeNull()
  const wrongCategory = version('v1')
  wrongCategory.dsl.graph!.nodes[0]!.data.label = 'File'
  expect(readVersion(wrongCategory, 'canvas', 'v1')).toBeNull()
  expect(
    readVersion(
      { ...version('v1'), canvas_category: 'unknown' },
      'canvas',
      'v1',
    ),
  ).toBeNull()
  const { nodes, edges } = graph()
  for (const raw of [
    undefined,
    '{',
    null,
    {},
    { graph: {} },
    { graph: { nodes } },
    { graph: { nodes: [], edges: [] } },
    { graph: { nodes: [...nodes, ...nodes], edges } },
    { graph: { nodes, edges: [{ source: 'begin', target: 'missing' }] } },
    { components: { begin: { obj: { component_name: 'Begin', params: {} } } } },
  ]) {
    expect(readSnapshot(raw)).toBeNull()
  }
})

it('accepts an empty legacy variable list without treating indices as variable names', () => {
  const legacy = { ...dsl(), variables: [] }
  const current = readSnapshot(dsl())!
  for (const raw of [legacy, JSON.stringify(legacy)]) {
    const snapshot = readSnapshot(raw)!
    expect(snapshot.variables).toEqual({})
    expect(compareSnapshots(snapshot, current).variables).toBe(false)
    expect(privateCopy(snapshot).variables).toEqual({})
  }
  expect(legacy.variables).toEqual([])
  expect(readSnapshot({ ...dsl(), variables: [{ name: 'input' }] })).toBeNull()
})

it('reads an older components-only version without inventing an initial canvas', () => {
  const legacy = JSON.stringify({
    components: {
      begin: {
        obj: { component_name: 'Begin', params: {} },
        upstream: [],
        downstream: ['reply'],
      },
      reply: {
        obj: { component_name: 'Message', params: { content: ['done'] } },
        upstream: ['begin'],
        downstream: [],
      },
    },
  })
  const snapshot = readVersion(
    { ...version('v1'), dsl: legacy },
    'canvas',
    'v1',
  )!
  expect(snapshot.graph.nodes.map((n) => n.id)).toEqual(['begin', 'reply'])
  expect(snapshot.graph.edges).toEqual([
    expect.objectContaining({ source: 'begin', target: 'reply' }),
  ])
  expect(privateCopy(snapshot).components.reply.obj.component_name).toBe(
    'Message',
  )
})

it('ignores wire order, layout, measurements, edge IDs and ephemeral model output', () => {
  const from = readSnapshot(dsl())!
  const to = structuredClone(from)
  to.graph.edges.reverse()
  to.graph.edges[0].id = 'react-flow-temp'
  to.graph.nodes.reverse()
  Object.assign(to.graph.nodes[1], {
    position: { x: 2000, y: -330 },
    selected: true,
    width: 800,
  })
  const form = to.graph.nodes[1].data.form as Record<string, unknown>
  form.outputs = { content: { type: 'string', value: secret } }
  form.model_output = secret
  to.graph.nodes[1].data.trace = secret
  expect(compareSnapshots(from, to)).toEqual({
    added: [],
    removed: [],
    changed: [],
    variables: false,
    connected: [],
    disconnected: [],
    rerouted: [],
  })
})

it('distinguishes a changed branch port from a new parallel connection', () => {
  const from = readSnapshot(dsl())!
  const to = structuredClone(from)
  to.graph.edges[0].sourceHandle = secret
  to.graph.edges.push({ ...to.graph.edges[0], id: 'parallel' })
  const diff = compareSnapshots(from, to)
  const link = { source: 'Question', target: 'Draft answer' }
  expect(diff.rerouted).toEqual([link])
  expect(diff.connected).toEqual([link])
  expect(diff.disconnected).toEqual([])
  expect(JSON.stringify(diff)).not.toContain(secret)
})

it('uses directed endpoints and keeps sensitive settings out of the result', () => {
  const from = readSnapshot(dsl())!
  const to = structuredClone(from)
  to.graph.edges[0] = { id: 'xy1', source: 'reply', target: 'agent' }
  to.graph.nodes[1].data.name = 'Compose'
  Object.assign(to.graph.nodes[1].data.form as object, {
    temperature: 0.4,
    prompts: [{ content: secret }],
    llm_id: secret,
    unknown_field: secret,
  })
  to.variables = { private: { value: secret } }
  const diff = compareSnapshots(from, to)
  expect(diff.connected).toEqual([{ source: 'Reply', target: 'Compose' }])
  expect(diff.disconnected).toEqual([
    { source: 'Question', target: 'Draft answer' },
  ])
  expect(diff.changed).toEqual([
    expect.objectContaining({ name: 'Compose', previousName: 'Draft answer' }),
  ])
  expect(diff.changed[0].fields).toEqual(
    expect.arrayContaining([
      { field: 'temperature', before: 0.2, after: 0.4 },
      { field: 'prompt' },
      { field: 'model' },
      { field: 'other' },
    ]),
  )
  expect(diff.variables).toBe(true)
  expect(JSON.stringify(diff)).not.toContain(secret)
  expect(JSON.stringify(diff)).not.toContain('unknown_field')
})

it('copies a fresh private graph without uploading credentials, attachments, share data or prior runs', () => {
  const raw = dsl()
  Object.assign(raw, {
    messages: [secret],
    references: [secret],
    history: [secret],
    path: [secret],
    answer: [secret],
    globals: {
      'sys.widget_settings': { published: true },
      'sys.files': [secret],
      'env.name': secret,
    },
    variables: { name: { type: 'string', value: secret } },
  })
  Object.assign(raw.graph!.nodes[0].data.form as object, {
    inputs: {
      upload: { type: 'file', name: 'photo', value: secret },
      service_api_token: { type: 'string', default: secret },
      passphrase: { type: 'string', value: secret },
      secure: { type: 'password', default_value: secret },
      topic: { type: 'string', default: 'Billing' },
    },
    security: {
      token: { token_value: secret },
      jwt: { secret },
      basic_auth: { password: secret },
    },
  })
  Object.assign(raw.graph!.nodes[1].data.form as object, {
    apiKey: secret,
    headers: secret,
    proxy: secret,
    secret,
    access_token: secret,
    privateKey: secret,
    file_ids: [secret],
    attachments: [secret],
    model_output: secret,
    tool_output: secret,
    url: 'https://example.test/?access_token=' + secret,
    outputs: {
      content: { type: 'string', value: secret },
      structured: {
        type: 'object',
        properties: { value: { type: 'string', value: secret } },
      },
      rows: { type: 'Array<string>', ref: 'agent@content' },
    },
    custom: [{ key: 'Authorization', value: secret }],
  })
  raw.graph!.nodes[1].data.trace = secret
  const original = JSON.stringify(raw)
  const result = privateCopy(readSnapshot(raw)!)
  expect(JSON.stringify(raw)).toBe(original)
  expect(result.globals).not.toHaveProperty('sys.widget_settings')
  expect(result.history).toEqual([])
  expect(result.variables?.name?.type).toBe('string')
  expect(result.graph?.nodes.map((node) => node.id)).toEqual([
    'begin',
    'agent',
    'reply',
  ])
  expect(result.components.agent.obj.params.max_tokens).toBe(900)
  expect(result.components.agent.obj.params.prompts).toEqual([
    { role: 'user', content: 'Initial prompt' },
  ])
  expect(result.components.agent.obj.params.outputs).toEqual({
    content: { type: 'string' },
    structured: { type: 'object', properties: { value: { type: 'string' } } },
    rows: { type: 'Array<string>', ref: 'agent@content' },
  })
  expect(result.components.begin.obj.params.inputs).toMatchObject({
    upload: { type: 'file', name: 'photo', value: '' },
    service_api_token: { type: 'string', default: '' },
    passphrase: { type: 'string', value: '' },
    secure: { type: 'password', default_value: '' },
    topic: { type: 'string', default: 'Billing' },
  })
  expect(JSON.stringify(result)).not.toContain(secret)
})

it('rejects unknown operators and pipelines before they can become an Agent copy', () => {
  for (const label of ['File', 'Parser', 'UnknownOperator']) {
    const source = graph()
    source.nodes[1].data.label = label
    const snapshot = readSnapshot(dsl(source))!
    expect(isAgentSnapshot(snapshot)).toBe(false)
    expect(() => privateCopy(snapshot)).toThrow(/Unsupported/)
  }
})

describe('checkpoint actions', () => {
  let client: QueryClient
  let root: Root
  let host: HTMLDivElement
  let nativeDialog: ReturnType<typeof stubNativeDialog>
  const button = (text: string, scope: ParentNode = host) =>
    [...scope.querySelectorAll('button')].find((el) =>
      el.textContent?.includes(text),
    )
  const settle = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 18))
    })
  const click = async (el: HTMLElement | undefined) => {
    expect(el).toBeDefined()
    await act(async () => el!.click())
    await settle()
  }
  function render(category = 'agent_canvas') {
    return act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <VersionDialog
            initialTab="history"
            canvasId="canvas"
            title="Original"
            canvasCategory={category}
            draft={() => dsl()}
            onPublish={vi.fn()}
            onOpenExplore={vi.fn()}
            onOpenWebhook={vi.fn()}
            versions={[
              { id: 'v1', name: 'Old', createdAt: 123 },
              { id: 'v2', name: 'Recent', createdAt: 456 },
            ]}
          />
        </QueryClientProvider>,
      ),
    )
  }
  beforeEach(async () => {
    await changeLanguage('en-US')
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    nativeDialog = stubNativeDialog()
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0)
      return 0
    })
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    client = new QueryClient()
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    host.remove()
    client.clear()
    nativeDialog.restore()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('downloads the selected checkpoint only as a sanitized, executable file', async () => {
    const selected = version('v1')
    const source = selected.dsl
    Object.assign(source.graph!.nodes[2]!.data.form as object, {
      content: ['Historical message'],
      api_key: secret,
    })
    source.history.push(secret)
    source.globals = { query: secret }
    const frozen = JSON.stringify(source)
    vi.spyOn(agentAPI, 'fetchVersion').mockResolvedValueOnce(selected)
    const download = vi
      .spyOn(downloads, 'downloadJsonFile')
      .mockImplementation(() => {})
    await render()
    await settle()
    await click(
      host.querySelector<HTMLButtonElement>(
        'button[aria-label="Export JSON"]',
      ) ?? undefined,
    )
    expect(download).toHaveBeenCalledOnce()
    const [file, name] = download.mock.calls[0]
    expect(name).toBe('Old.json')
    expect(file).toEqual(exportDsl(source))
    expect(JSON.stringify(file)).not.toContain(secret)
    expect(importDsl(file).dsl.components.reply.obj.params.content).toEqual([
      'Historical message',
    ])
    expect(JSON.stringify(source)).toBe(frozen)
  })
  it('keeps a missing or cross-canvas snapshot unavailable and offers a read retry without creating anything', async () => {
    const get = vi
      .spyOn(agentAPI, 'fetchVersion')
      .mockResolvedValueOnce(version('other'))
      .mockResolvedValueOnce(version('v1'))
    const create = vi
      .spyOn(agentAPI, 'createAgentFromVersion')
      .mockResolvedValue('new')
    await render()
    await settle()
    expect(host.textContent).toContain('no verifiable canvas')
    expect(host.querySelector('button[aria-label="Export JSON"]')).toBeNull()
    expect(button('Create copy')).toBeUndefined()
    await click(button('Retry'))
    expect(get).toHaveBeenCalledTimes(2)
    expect(button('Create copy')).toBeDefined()
    expect(create).not.toHaveBeenCalled()
  })
  it('cannot use the last successful graph while a different version is loading', async () => {
    let complete!: (value: AgentFlow) => void
    vi.spyOn(agentAPI, 'fetchVersion')
      .mockResolvedValueOnce(version('v1'))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            complete = resolve
          }),
      )
    await render()
    await settle()
    expect(button('Create copy')).toBeDefined()
    await click(button('Recent'))
    expect(button('Create copy')).toBeUndefined()
    expect(button('Retry')).toBeUndefined()
    complete(version('v2'))
    await settle()
    expect(button('Create copy')).toBeDefined()
    await render('dataflow_canvas')
    expect(button('Create copy')).toBeUndefined()
  })
  it('requires confirmation, locks parallel submits and retries an unconfirmed creation only on request', async () => {
    let finish!: (id: string) => void
    vi.spyOn(agentAPI, 'fetchVersion').mockResolvedValue(version('v1'))
    const create = vi
      .spyOn(agentAPI, 'createAgentFromVersion')
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve
          }),
      )
      .mockResolvedValueOnce('independent')
    await render()
    await settle()
    await click(button('Create copy'))
    const modal = document.querySelector('dialog')!
    expect(create).not.toHaveBeenCalled()
    const submit = button('Create copy', modal)!
    await act(async () => {
      submit.click()
      submit.click()
    })
    expect(create).toHaveBeenCalledTimes(1)
    finish('canvas')
    await settle()
    expect(modal.querySelector('[role=alert]')).toBeTruthy()
    expect(create).toHaveBeenCalledTimes(1)
    await click(button('Checked list', modal))
    expect(create).toHaveBeenCalledTimes(2)
    expect(modal.querySelector('a')?.getAttribute('href')).toBe(
      '/agent/independent',
    )
    expect(modal.querySelector('a')?.getAttribute('target')).toBe('_blank')
  })
})
