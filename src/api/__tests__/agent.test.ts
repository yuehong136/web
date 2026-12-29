import assert from 'node:assert/strict'
import test from 'node:test'
import { agentAPI } from '../agent'
import { apiClient, type RequestConfig } from '../client'
import { AgentCanvasCategory, AgentCanvasType } from '@/types/agent'

test('version copies accept Go and Python confirmations of a new private Agent', async (t) => {
  const dsl = {
    components: {},
    variables: {},
    globals: {},
    history: [],
    messages: [],
    retrieval: [],
    reference: [],
  }
  const created = {
    id: 'new',
    title: 'Copy',
    permission: 'me',
    release: false,
    canvas_category: 'agent_canvas',
  }
  let response: unknown
  const transport = t.mock.method(
    globalThis,
    'fetch',
    async (url: string, init?: RequestInit) => {
      assert.ok(url.endsWith('/api/v1/agents'))
      assert.equal(init?.method, 'POST')
      assert.deepEqual(JSON.parse(String(init?.body)), {
        title: 'Copy',
        permission: 'me',
        dsl,
      })
      return Response.json(response)
    },
  )
  for (response of [
    { code: 0, data: created },
    { retcode: 0, retmsg: 'success', data: created },
  ]) {
    assert.equal(await agentAPI.createAgentFromVersion('Copy', dsl), 'new')
  }
  const unconfirmed = [
    null,
    {},
    { ...created, id: '../other' },
    { ...created, permission: 'team' },
    { ...created, release: true },
    { ...created, canvas_category: 'dataflow_canvas' },
  ]
  const errors = [
    { code: 101, data: created },
    { retcode: '0', data: created },
    created,
    ...unconfirmed.map((data) => ({ code: 0, data })),
  ]
  for (response of errors)
    await assert.rejects(agentAPI.createAgentFromVersion('Copy', dsl))
  assert.equal(transport.mock.calls.length, 2 + errors.length)
})

test('setAgent sends pipeline canvas_category when creating a pipeline', async () => {
  const originalPost = apiClient.post
  const calls: Array<{ endpoint: string; data: unknown }> = []

  apiClient.post = (async (endpoint: string, data?: unknown) => {
    calls.push({ endpoint, data })
    return { id: 'pipeline-1' }
  }) as typeof apiClient.post

  try {
    await agentAPI.setAgent({
      title: 'Pipeline',
      canvas_type: AgentCanvasType.PIPELINE,
      dsl: { graph: { nodes: [], edges: [] } },
    })
  } finally {
    apiClient.post = originalPost
  }

  assert.equal(calls.length, 1)
  assert.equal(calls[0]?.endpoint, '/agents')
  assert.equal(
    (calls[0]?.data as Record<string, unknown>).canvas_category,
    AgentCanvasCategory.INGESTION,
  )
})

test('setAgent does not backfill agent_canvas during graph-only updates', async () => {
  const originalPut = apiClient.put
  const calls: Array<{ endpoint: string; data: unknown }> = []

  apiClient.put = (async (endpoint: string, data?: unknown) => {
    calls.push({ endpoint, data })
    return { update_time: 1234 }
  }) as typeof apiClient.put

  try {
    await agentAPI.setAgent({
      id: 'pipeline-1',
      title: 'Pipeline',
      dsl: { graph: { nodes: [], edges: [] } },
    })
  } finally {
    apiClient.put = originalPut
  }

  assert.equal(calls.length, 1)
  assert.equal(calls[0]?.endpoint, '/agents/pipeline-1')
  assert.equal(
    'permission' in JSON.parse(JSON.stringify(calls[0]?.data)),
    false,
  )
  assert.equal(
    'canvas_category' in ((calls[0]?.data as Record<string, unknown>) || {}),
    false,
  )
})

test('updateSetting maps basic settings to the RESTful agent update contract', async () => {
  const originalPut = apiClient.put
  const calls: Array<{
    endpoint: string
    data: unknown
    baseURL?: string
  }> = []

  apiClient.put = (async (
    endpoint: string,
    data?: unknown,
    config?: { baseURL?: string },
  ) => {
    calls.push({ endpoint, data, baseURL: config?.baseURL })
    return { update_time: 1234 }
  }) as typeof apiClient.put

  try {
    await agentAPI.updateSetting({
      id: 'agent/with space',
      title: 'Renamed agent',
      description: 'Updated description',
      avatar: 'avatar.svg',
      permission: 'write',
    })
  } finally {
    apiClient.put = originalPut
  }

  assert.deepEqual(calls, [
    {
      endpoint: '/agents/agent%2Fwith%20space',
      data: {
        title: 'Renamed agent',
        description: 'Updated description',
        avatar: 'avatar.svg',
        permission: 'write',
      },
      baseURL: 'http://localhost:8000/api',
    },
  ])
})

test('runAgent uses the RESTful agent completion endpoint', async () => {
  const originalFetch = globalThis.fetch
  const calls: Array<{ url: string; body: Record<string, unknown> }> = []

  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(url),
      body: JSON.parse(String(init?.body || '{}')) as Record<string, unknown>,
    })
    return new Response('data:{"event":"node_started"}\n\n')
  }) as typeof fetch

  try {
    await agentAPI.runAgent({
      id: 'agent-1',
      query: 'hello',
      session_id: 'session-1',
      inputs: { city: '杭州' },
      files: [],
    })
  } finally {
    globalThis.fetch = originalFetch
  }

  assert.equal(calls.length, 1)
  assert.equal(
    calls[0]?.url,
    'http://localhost:8000/api/v1/agents/chat/completions',
  )
  assert.equal(calls[0]?.body.stream, true)
  assert.equal(calls[0]?.body.agent_id, 'agent-1')
  assert.equal(calls[0]?.body.query, 'hello')
  assert.equal(calls[0]?.body.session_id, 'session-1')
})

test('runPipeline queues the saved graph and uploads once without Agent session fields', async () => {
  const originalFetch = globalThis.fetch
  const controller = new AbortController()
  const files = [{ id: 'upload' }]
  const receipt = Response.json({
    retcode: 0,
    retmsg: 'success',
    data: { message_id: 'queued' },
  })
  let requests = 0
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    requests++
    assert.equal(
      String(url),
      'http://localhost:8000/api/v1/agents/chat/completions',
    )
    assert.equal(init?.method, 'POST')
    assert.equal(init?.signal, controller.signal)
    assert.deepEqual(JSON.parse(String(init?.body)), {
      agent_id: 'graph',
      stream: false,
      files,
    })
    return receipt
  }) as typeof fetch
  try {
    assert.equal(
      await agentAPI.runPipeline('graph', files, controller.signal),
      receipt,
    )
    assert.equal(requests, 1)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('runAgentSession uses the consolidated RESTful completion endpoint', async () => {
  const originalFetch = globalThis.fetch
  const calls: Array<{ url: string; body: Record<string, unknown> }> = []

  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(url),
      body: JSON.parse(String(init?.body || '{}')) as Record<string, unknown>,
    })
    return new Response('data:{"event":"message"}\n\n')
  }) as typeof fetch

  try {
    await agentAPI.runAgentSession({
      id: 'agent-1',
      query: 'hello',
      session_id: 'session-1',
      inputs: {},
      files: [],
    })
  } finally {
    globalThis.fetch = originalFetch
  }

  assert.equal(
    calls[0]?.url,
    'http://localhost:8000/api/v1/agents/chat/completions',
  )
  assert.equal(calls[0]?.body.stream, true)
  assert.equal(calls[0]?.body.agent_id, 'agent-1')
  assert.equal(calls[0]?.body.session_id, 'session-1')
})

test('downloadFile sends only the file ID with authenticated ownership', async () => {
  const originalGet = apiClient.get
  const calls: Array<{
    endpoint: string
    params?: Record<string, unknown>
  }> = []

  apiClient.get = (async (
    endpoint: string,
    config?: { params?: Record<string, unknown> },
  ) => {
    calls.push({ endpoint, params: config?.params })
    return new Response()
  }) as typeof apiClient.get

  try {
    await agentAPI.downloadFile('file-1')
  } finally {
    apiClient.get = originalGet
  }

  assert.deepEqual(calls, [
    {
      endpoint: '/agents/download',
      params: { id: 'file-1' },
    },
  ])
})

test('agent webhooks use the consolidated RESTful endpoints', async () => {
  const originalStorage = globalThis.localStorage
  Reflect.set(globalThis, 'localStorage', { getItem: () => 'test-owner' })
  const originalFetch = globalThis.fetch
  const originalGet = apiClient.get
  const fetchCalls: string[] = []
  const getCalls: string[] = []

  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers)
    assert.equal(headers.get('X-Webhook-Authorization'), 'Basic test')
    assert.equal(headers.get('Authorization'), 'Bearer test-owner')
    assert.equal(init?.redirect, 'error')
    fetchCalls.push(String(url))
    return new Response()
  }) as typeof fetch
  apiClient.get = (async (endpoint: string) => {
    getCalls.push(endpoint)
    return { events: [] }
  }) as typeof apiClient.get

  try {
    await agentAPI.testWebhook({
      canvasId: 'agent-1',
      method: 'POST',
      query: {},
      headers: { authorization: 'Basic test' },
      body: {},
      contentType: 'application/json',
    })
    await agentAPI.fetchWebhookTrace('agent-1')
  } finally {
    Reflect.set(globalThis, 'localStorage', originalStorage)
    globalThis.fetch = originalFetch
    apiClient.get = originalGet
  }

  assert.deepEqual(fetchCalls, ['/api/v1/agents/agent-1/webhook/test'])
  assert.deepEqual(getCalls, ['/agents/agent-1/webhook/logs'])
})

test('agent tag APIs preserve tokens and REST envelopes through the domain client', async () => {
  const originalGet = apiClient.get
  const originalPut = apiClient.put
  const calls: unknown[] = []
  apiClient.get = (async (endpoint: string, config: unknown) => {
    calls.push({ endpoint, config })
    return endpoint === '/agents' ? { canvas: [], total: 0 } : []
  }) as typeof apiClient.get
  apiClient.put = (async (endpoint: string, body: unknown) => {
    calls.push({ endpoint, body })
    return true
  }) as typeof apiClient.put
  try {
    await agentAPI.listAgents({
      tags: ['ml', '100%'],
      owner_ids: ['owner'],
      page: 2,
      page_size: 12,
      keywords: 'search',
      canvas_category: 'agent_canvas',
      canvas_type: 'Support',
      orderby: 'title',
      desc: false,
    })
    await agentAPI.listAgentTags('dataflow_canvas')
    await agentAPI.updateAgentTags('agent / id', ['one,two', ' ML '])
  } finally {
    apiClient.get = originalGet
    apiClient.put = originalPut
  }
  const list = calls[0] as { endpoint: string; config: { params: unknown } }
  assert.equal(list.endpoint, '/agents')
  assert.deepEqual(list.config.params, {
    tags: 'ml,100%',
    owner_ids: 'owner',
    page: 2,
    page_size: 12,
    keywords: 'search',
    canvas_category: 'agent_canvas',
    canvas_type: 'Support',
    orderby: 'title',
    desc: false,
  })
  assert.equal((calls[1] as { endpoint: string }).endpoint, '/agents/tags')
  assert.deepEqual(
    (calls[1] as { config: { params: unknown } }).config.params,
    { canvas_category: 'dataflow_canvas' },
  )
  assert.deepEqual(calls[2], {
    endpoint: '/agents/agent%20%2F%20id/tags',
    body: { tags: ['one,two', ' ML '] },
  })
})

test('public single and multi upload use the beta header with local auth disabled', async () => {
  const originalUpload = apiClient.upload
  const originalRepeated = apiClient.uploadRepeated
  const calls: unknown[] = []
  apiClient.upload = (async (...args: unknown[]) => {
    calls.push(args)
    return { id: 'one' }
  }) as typeof apiClient.upload
  apiClient.uploadRepeated = (async (...args: unknown[]) => {
    calls.push(args)
    return [{ id: 'one' }, { id: 'two' }]
  }) as typeof apiClient.uploadRepeated
  const file = new File(['bytes'], 'test.txt')
  try {
    await agentAPI.uploadPublicFile('agent/1', file, 'public-beta')
    await agentAPI.uploadPublicFile('agent/1', [file, file], 'public-beta')
  } finally {
    apiClient.upload = originalUpload
    apiClient.uploadRepeated = originalRepeated
  }
  assert.deepEqual(calls, [
    [
      '/agents/agent%2F1/upload',
      file,
      undefined,
      {
        skipAuth: true,
        baseURL: '/api',
        headers: { Authorization: 'Bearer public-beta' },
      },
    ],
    [
      '/agents/agent%2F1/upload',
      'file',
      [file, file],
      undefined,
      {
        skipAuth: true,
        baseURL: '/api',
        headers: { Authorization: 'Bearer public-beta' },
      },
    ],
  ])
})

test('public progress upload supplies beta while debug upload uses the login token', async () => {
  const originalXHR = globalThis.XMLHttpRequest
  const originalStorage = globalThis.localStorage
  const requests: Array<{ url: string; headers: Record<string, string> }> = []
  class UploadRequest {
    status = 200
    responseText = '{"retcode":0,"data":{"id":"uploaded"}}'
    upload = { onprogress: undefined }
    onload?: () => void
    onerror?: () => void
    headers: Record<string, string> = {}
    open(_method: string, url: string) {
      requests.push({ url, headers: this.headers })
    }
    setRequestHeader(name: string, value: string) {
      this.headers[name] = value
    }
    send() {
      this.onload?.()
    }
  }
  Reflect.set(globalThis, 'XMLHttpRequest', UploadRequest)
  Reflect.set(globalThis, 'localStorage', { getItem: () => 'login-token' })
  try {
    assert.deepEqual(
      await agentAPI.uploadPublicCanvasFileWithProgress(
        'agent-1',
        new File(['x'], 'x'),
        'public-beta',
      ),
      { id: 'uploaded' },
    )
    await agentAPI.uploadCanvasFileWithProgress('agent-1', new File(['x'], 'x'))
  } finally {
    Reflect.set(globalThis, 'XMLHttpRequest', originalXHR)
    Reflect.set(globalThis, 'localStorage', originalStorage)
  }
  assert.equal(requests[0]?.url, '/api/v1/agents/agent-1/upload')
  assert.deepEqual(requests[0]?.headers, {
    Authorization: 'Bearer public-beta',
  })
  assert.deepEqual(requests[1]?.headers, {
    Authorization: 'Bearer login-token',
  })
})

test('public upload carries beta through the real multipart client', async () => {
  const originalFetch = globalThis.fetch
  const calls: Array<{ url: string; headers: Headers; body: FormData }> = []
  apiClient.setAuthToken('stored-login-must-not-win')
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      headers: new Headers(init?.headers),
      body: init?.body as FormData,
    })
    return new Response('{"retcode":0,"data":{"id":"uploaded"}}', {
      headers: { 'Content-Type': 'application/json' },
    })
  }) as typeof fetch
  try {
    await agentAPI.uploadPublicFile(
      'agent-1',
      new File(['one'], 'one.txt'),
      'beta-upload',
    )
    await agentAPI.uploadPublicFile(
      'agent-1',
      [new File(['a'], 'a.txt'), new File(['b'], 'b.txt')],
      'beta-upload',
    )
    assert.deepEqual(
      calls.map((call) => call.headers.get('authorization')),
      ['Bearer beta-upload', 'Bearer beta-upload'],
    )
    assert.deepEqual(
      calls.map((call) => call.url),
      ['/api/v1/agents/agent-1/upload', '/api/v1/agents/agent-1/upload'],
    )
    assert.deepEqual(
      calls.map((call) => call.body.getAll('file').length),
      [1, 2],
    )
    assert(calls.every((call) => !call.headers.has('content-type')))
  } finally {
    globalThis.fetch = originalFetch
    apiClient.setAuthToken(null)
  }
})

test('setAgent forwards classification labels without changing execution category', async () => {
  const originalPut = apiClient.put
  const calls: Record<string, unknown>[] = []
  apiClient.put = (async (_endpoint: string, data: Record<string, unknown>) => {
    calls.push(data)
    return { update_time: 1234 }
  }) as typeof apiClient.put
  try {
    await agentAPI.setAgent({
      id: 'agent',
      title: 'Tagged',
      canvas_type: 'Support',
    })
    await agentAPI.setAgent({ id: 'agent', title: 'Clear', canvas_type: '' })
    await agentAPI.setAgent({ id: 'agent', title: 'Preserve' })
    await agentAPI.setAgent({
      id: 'agent',
      title: 'Pipeline',
      canvas_type: 'Support',
      canvas_category: AgentCanvasCategory.INGESTION,
    })
    assert.equal(calls[0].canvas_type, 'Support')
    assert.equal('canvas_category' in calls[0], false)
    assert.equal(calls[1].canvas_type, '')
    assert.equal('canvas_category' in calls[1], false)
    assert.equal('canvas_type' in calls[2], false)
    assert.equal(calls[3].canvas_category, AgentCanvasCategory.INGESTION)
  } finally {
    apiClient.put = originalPut
  }
})

test('fetchSessions exports all matching pages within the REST limit', async (t) => {
  const get = t.mock.method(
    apiClient,
    'get',
    async (_endpoint: string, config?: RequestConfig) => {
      const query = config?.params as {
        page: number
        page_size: number
        keywords: string
      }
      assert.equal(config?.withEnvelope, true)
      assert.equal(query.page_size, 100)
      const total = query.keywords === 'empty' ? 0 : 201
      const offset = (query.page - 1) * 100
      return {
        total,
        data: Array.from(
          { length: Math.max(0, Math.min(100, total - offset)) },
          (_, index) => ({
            id: String(offset + index + 1),
            name: 'Session',
          }),
        ),
      }
    },
  )
  const result = await agentAPI.fetchSessions(
    'agent',
    { page: 4, page_size: 12, keywords: 'matching', desc: false },
    { allPages: true },
  )
  assert.ok(!Array.isArray(result))
  assert.equal(result.total, 201)
  assert.equal(result.sessions.length, 201)
  assert.equal(result.sessions.at(-1)?.id, '201')
  assert.deepEqual(
    await agentAPI.fetchSessions(
      'agent',
      { keywords: 'empty' },
      { allPages: true },
    ),
    {
      total: 0,
      sessions: [],
    },
  )
  assert.deepEqual(
    get.mock.calls.map(({ arguments: [, config] }) => config?.params),
    [
      { page: 1, page_size: 100, keywords: 'matching', desc: false },
      { page: 2, page_size: 100, keywords: 'matching', desc: false },
      { page: 3, page_size: 100, keywords: 'matching', desc: false },
      { page: 1, page_size: 100, keywords: 'empty' },
    ],
  )
})

test('shared tool traces use the beta header and never the signed-in trace route', async (t) => {
  const controller = new AbortController()
  const get = t.mock.method(
    apiClient,
    'get',
    async (path: string, options: RequestConfig) => {
      assert.equal(path, '/agentbots/a%2Fb/logs/m%2F1')
      assert.equal(options.skipAuth, true)
      assert.equal(options.signal, controller.signal)
      assert.deepEqual(options.headers, { Authorization: 'Bearer shared' })
      assert.equal(options.baseURL, agentAPI.externalApiBase.baseURL)
      assert.equal(options.responseContract, 'rest200')
      assert.equal(options.withEnvelope, true)
      return { retcode: 0, data: {} }
    },
  )
  await agentAPI.fetchSharedTrace('a/b', 'm/1', 'shared', controller.signal)
  assert.equal(get.mock.callCount(), 1)
})

test('a log reader distinguishes expiry from malformed data and never follows old trace envelopes', async (t) => {
  const call = { tool_name: 'lookup', path: 'Agent', elapsed_time: 0.5 }
  const step = { component_id: 'agent', trace: [call] }
  let data: unknown = {}
  const get = t.mock.method(apiClient, 'get', async () => ({
    retcode: 0,
    data,
  }))
  const read = () => agentAPI.fetchTrace('agent', 'message')
  const shared = () => agentAPI.fetchSharedTrace('agent', 'message', 'beta')
  assert.deepEqual(await read(), [])
  assert.deepEqual(await shared(), [])
  data = [step]
  assert.deepEqual(await read(), data)
  assert.deepEqual(await shared(), ['lookup'])
  for (const malformed of [
    null,
    [],
    { trace: [step] },
    { data: [step] },
    { traces: [step] },
    [{ trace: [] }],
    [{ ...step, trace: [null] }],
  ]) {
    data = malformed
    const before = get.mock.callCount()
    await assert.rejects(read(), { code: 'INVALID_TRACE' })
    await assert.rejects(shared(), { code: 'INVALID_TRACE' })
    assert.equal(get.mock.callCount(), before + 2)
  }
  for (const illegal of [
    { ...call, arguments: { secret: 'private' } },
    { ...call, result: 'private' },
    { tool_name: 'alone' },
    { ...call, tool_name: '' },
    { ...call, elapsed_time: -1 },
  ]) {
    data = [{ ...step, trace: [illegal] }]
    await assert.rejects(shared(), { code: 'INVALID_TRACE' })
  }
})

test('a shared agent is asked for the version its link names', async (t) => {
  const paths: string[] = []
  t.mock.method(apiClient, 'get', async (path: string) => {
    paths.push(path)
    return { title: 'Shared', inputs: {} }
  })
  await agentAPI.fetchExternalAgentInputs('agent', 'public')
  await agentAPI.fetchExternalAgentInputs('agent', 'public', true)
  assert.deepEqual(paths, [
    '/agentbots/agent/inputs',
    '/agentbots/agent/inputs?release=true',
  ])
})

test('copies keep the category and surface scoped conflicts without retrying another category', async (t) => {
  const dsl = {
    components: {},
    variables: {},
    globals: {},
    history: [],
    messages: [],
    retrieval: [],
    reference: [],
  }
  const source = {
    id: 'source',
    canvas_category: AgentCanvasCategory.INGESTION,
    canvas_type: 'Imported',
    avatar: 'pipeline',
    description: 'demo',
  }
  const created = {
    id: 'new-copy',
    title: 'Copy',
    permission: 'me',
    release: false,
    canvas_category: AgentCanvasCategory.INGESTION,
  }
  let reply: unknown = { code: 0, data: created }
  const transport = t.mock.method(
    globalThis,
    'fetch',
    async (url: string, init?: RequestInit) => {
      assert.ok(url.endsWith('/api/v1/agents'))
      assert.equal(init?.method, 'POST')
      assert.deepEqual(JSON.parse(String(init?.body)), {
        title: 'Copy',
        permission: 'me',
        canvas_category: 'dataflow_canvas',
        canvas_type: 'Imported',
        avatar: 'pipeline',
        description: 'demo',
        dsl,
      })
      return Response.json(reply)
    },
  )
  assert.equal(await agentAPI.createAgentCopy('Copy', dsl, source), 'new-copy')
  for (reply of [
    { code: 102, message: 'Copy already exists.' },
    { retcode: 102, retmsg: 'Copy already exists.' },
    { code: 0, data: { ...created, id: source.id } },
    { code: 0, data: { ...created, canvas_category: 'agent_canvas' } },
  ]) {
    await assert.rejects(agentAPI.createAgentCopy('Copy', dsl, source))
  }
  assert.equal(transport.mock.calls.length, 5)
})

test('save receipts require a valid server timestamp and never synthesize a canvas', async () => {
  const original = apiClient.put
  const request = { id: 'a1', title: 'Saved' }
  try {
    for (const data of [
      true,
      false,
      null,
      {},
      { update_time: 0 },
      { update_time: '1234' },
      { update_time: -1 },
      { update_time: Infinity },
    ]) {
      apiClient.put = (async () => data) as typeof apiClient.put
      await assert.rejects(agentAPI.setAgent(request), {
        code: 'INVALID_AGENT_RECEIPT',
      })
      await assert.rejects(agentAPI.updateSetting(request), {
        code: 'INVALID_AGENT_RECEIPT',
      })
    }
    apiClient.put = (async () => ({
      update_time: 1789012345678,
    })) as typeof apiClient.put
    assert.deepEqual(await agentAPI.setAgent(request), {
      update_time: 1789012345678,
    })
  } finally {
    apiClient.put = original
  }
})

test('Agent pages distinguish empty collections from retired or incomplete replies', async (t) => {
  let payload: unknown
  const get = t.mock.method(apiClient, 'get', async () => payload)
  for (const data of [
    null,
    [],
    { canvas: [] },
    { canvas: [{ id: 'a' }], total: 0 },
    { canvas: [], total: '0' },
  ]) {
    payload = data
    await assert.rejects(agentAPI.listAgents(), {
      code: 'INVALID_LIST_RESPONSE',
    })
  }
  for (const data of [
    [],
    null,
    { sessions: [], total: 0 },
    { data: { sessions: [], total: 0 }, total: 0 },
    { data: [] },
    { data: [{ id: 'a' }], total: 1 },
    { data: [{ id: 'a', name: 'n', user_id: 'u' }], total: 1 },
    { data: [{ id: 'a', message: [] }], total: 1 },
    { data: [{ id: 'a', messages: false }], total: 1 },
  ]) {
    payload = data
    await assert.rejects(agentAPI.fetchSessions('demo'), {
      code: 'INVALID_LIST_RESPONSE',
    })
  }
  payload = { canvas: [], total: 0 }
  assert.deepEqual(await agentAPI.listAgents(), payload)
  payload = { data: [], total: 7 }
  assert.deepEqual(await agentAPI.fetchSessions('demo'), {
    sessions: [],
    total: 7,
  })
  const sessions = [{ id: 'external', name: 'Short summary' }]
  payload = { data: sessions, total: 1 }
  const params = { id: 'external', user_id: 'reader', dsl: false }
  assert.deepEqual(await agentAPI.fetchSessions('demo', params), {
    sessions,
    total: 1,
  })
  const config = (
    get.mock.calls.at(-1)?.arguments as unknown[]
  )[1] as RequestConfig
  assert.equal(config.withEnvelope, true)
  assert.deepEqual(config.params, params)
  assert.equal(get.mock.calls.length, 17)
})
