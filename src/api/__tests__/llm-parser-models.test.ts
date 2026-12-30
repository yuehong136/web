import {
  hasSelectedModelCapability,
  selectedModelToolSupport,
} from '@/stores/model'
import { llmAPI, projectTenantModels } from '@/api/llm'
import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError, apiClient } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'
import { tenantModelSchema } from '@/api/llm-provider-types'

const fixtureId = (index: number) => index.toString(16).padStart(32, 'a')
const model = (index: number) => ({
  id: fixtureId(index),
  name: 'same',
  provider_id: 'p',
  provider_name: 'Provider',
  instance_id: `i${index}`,
  instance_name: `instance-${index}`,
  model_types: ['chat', 'image2text'],
  status: 'active',
  effective_status: 'active',
  max_tokens: 0,
  is_tools: false,
})
const response = (data: unknown) =>
  new Response(JSON.stringify({ code: 0, message: 'success', data }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
test('projects exact opaque identities and a single connection name without querying legacy credentials', async (t) => {
  const calls: { url: URL; init?: RequestInit }[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: new URL(String(input)), init })
      return response({ items: [model(17)], total: 1, page: 1, page_size: 100 })
    },
  )
  const configured = await llmAPI.getMyLLMs()
  assert.equal(configured.Provider.llm[0].id, fixtureId(17))
  assert.equal(configured.Provider.llm[0].label, 'same')
  assert.equal(configured.Provider.llm[0].max_tokens, 0)
  const listed = (await llmAPI.list({ available: true })).Provider[0]
  assert.equal(listed.id, fixtureId(17))
  assert.equal(listed.llm_name, 'same')
  assert.equal(listed.available, true)
  for (const { url, init } of calls) {
    assert.equal(url.pathname, '/api/v1/models')
    assert.equal(url.searchParams.get('page'), '1')
    assert.equal(url.searchParams.get('page_size'), '100')
    assert.equal(url.searchParams.has('include_details'), false)
    assert.equal(init?.method, 'GET')
  }
})
test('adds instance names only for same-name models on distinct usable connections within a provider', async (t) => {
  const rows = [
    model(1),
    model(2),
    { ...model(3), name: 'unique', instance_name: 'default' },
    { ...model(4), name: 'unique', effective_status: 'inactive' },
    { ...model(5), provider_name: 'Other' },
  ]
  t.mock.method(globalThis, 'fetch', async () =>
    response({ items: rows, total: rows.length, page: 1, page_size: 100 }),
  )
  const configured = await llmAPI.getMyLLMs()
  const listed = await llmAPI.list({ available: true })
  assert.deepEqual(
    configured.Provider.llm.map((row) => [row.id, row.label]),
    [
      [fixtureId(1), 'same · instance-1'],
      [fixtureId(1), 'same · instance-1'],
      [fixtureId(2), 'same · instance-2'],
      [fixtureId(2), 'same · instance-2'],
      [fixtureId(3), 'unique'],
      [fixtureId(3), 'unique'],
      [fixtureId(4), 'unique'],
      [fixtureId(4), 'unique'],
    ],
  )
  assert.equal(configured.Other.llm[0].label, 'same')
  assert.equal(listed.Other[0].llm_name, 'same')
  for (const row of listed.Provider) {
    assert.equal(
      row.llm_name,
      configured.Provider.llm.find((item) => item.id === row.id)?.label,
    )
  }
})

test('counts connections rather than capabilities or model rows', () => {
  const rows = projectTenantModels([
    model(1),
    { ...model(2), instance_id: 'i1', instance_name: 'instance-1' },
  ] as Parameters<typeof projectTenantModels>[0])
  assert.ok(rows.Provider.llm.every((row) => row.label === 'same'))
  assert.deepEqual(
    rows.Provider.llm.map((row) => row.reference),
    [1, 1, 2, 2].map(fixtureId),
  )
})
test('keeps the parameters a listed image generation model takes and gives other models none', async (t) => {
  const image_generation = {
    parameters: {
      size: { type: 'string', examples: ['auto', '1024x1024'] },
      n: { type: 'integer', minimum: 1, maximum: 10 },
    },
    per_request: ['size'],
  }
  t.mock.method(globalThis, 'fetch', async () =>
    response({
      items: [
        { ...model(1), model_types: ['image_generation'], image_generation },
        { ...model(2), model_types: ['chat'] },
      ],
      total: 2,
      page: 1,
      page_size: 100,
    }),
  )
  const [image, chat] = (await llmAPI.getMyLLMs()).Provider.llm
  assert.deepEqual(image.image_generation, image_generation)
  assert.equal(chat.image_generation, undefined)
})
test('requires complete stable pagination and rejects duplicates, missing totals, malformed IDs and partial inventories', async (t) => {
  let wire: unknown
  const fetch = t.mock.method(globalThis, 'fetch', async () => response(wire))
  for (const invalid of [
    { items: [], page: 1, page_size: 100 },
    { items: [], total: 1, page: 1, page_size: 100 },
    { items: [model(1), model(1)], total: 2, page: 1, page_size: 100 },
    { items: [model(1)], total: 2, page: 1, page_size: 100 },
    { items: [{ ...model(1), id: '1' }], total: 1, page: 1, page_size: 100 },
    {
      items: [{ ...model(1), id: 1 }],
      total: 1,
      page: 1,
      page_size: 100,
    },
    {
      items: [{ ...model(1), model_types: ['chat', 'chat'] }],
      total: 1,
      page: 1,
      page_size: 100,
    },
    {
      items: [{ ...model(1), max_tokens: -1 }],
      total: 1,
      page: 1,
      page_size: 100,
    },
    { items: [], total: '0', page: 1, page_size: 100 },
  ]) {
    wire = invalid
    await assert.rejects(
      modelProvidersAPI.models(),
      (error: unknown) =>
        error instanceof APIError && error.code === 'INVALID_MODEL_INVENTORY',
    )
  }
  wire = { items: [], total: 0, page: 1, page_size: 100 }
  assert.deepEqual(await modelProvidersAPI.models(), [])
  let page = 0
  fetch.mock.mockImplementation(async () => {
    page++
    return response({
      items:
        page === 1
          ? Array.from({ length: 100 }, (_, i) => model(i + 1))
          : [model(101)],
      total: 101,
      page,
      page_size: 100,
    })
  })
  assert.equal((await modelProvidersAPI.models()).length, 101)
  assert.equal(page, 2)
})
test('rejects a changed owner between pages and honors caller cancellation', async (t) => {
  apiClient.setAuthToken('owner-a')
  t.mock.method(globalThis, 'fetch', async () => {
    apiClient.setAuthToken('owner-b')
    return response({ items: [], total: 0, page: 1, page_size: 100 })
  })
  try {
    await assert.rejects(modelProvidersAPI.models())
    const controller = new AbortController()
    controller.abort()
    await assert.rejects(
      modelProvidersAPI.models(controller.signal),
      (error: unknown) =>
        error instanceof DOMException && error.name === 'AbortError',
    )
  } finally {
    apiClient.setAuthToken(null)
  }
})
test('preserves business failures through the real APIClient for both supported envelopes', async (t) => {
  let wire: unknown
  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(JSON.stringify(wire), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
  )
  for (wire of [
    { code: 109, message: 'access denied', data: {} },
    { retcode: 109, retmsg: 'access denied', data: {} },
  ])
    for (const read of [() => llmAPI.getMyLLMs(), () => llmAPI.list()])
      await assert.rejects(
        read(),
        (error: unknown) =>
          error instanceof APIError &&
          error.status === 200 &&
          error.code === '109',
      )
})
test('encodes management identities, preserves empty instance catalogs, and sends explicit default clearing', async (t) => {
  const calls: { url: URL; init?: RequestInit }[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: new URL(String(input)), init })
      return response(
        init?.method === 'POST'
          ? {
              id: fixtureId(3),
              provider_id: 'p',
              provider_name: 'a/b',
              instance_name: 'primary',
              has_api_key: true,
              base_url: '',
              region: '',
              status: 'active',
            }
          : true,
      )
    },
  )
  const created = await modelProvidersAPI.createInstance('a/b', {
    instance_name: 'primary',
    api_key: 'synthetic',
    base_url: '',
    region: '',
    model_ids: [],
  })
  assert.equal(created.id, fixtureId(3))
  await modelProvidersAPI.updateInstance('a/b', 'name @1', {
    api_key: '',
    region: '',
  })
  await modelProvidersAPI.setDefault('ocr', '')
  await modelProvidersAPI.updateInstance('a/b', 'stable-id', {
    instance_name: 'backup',
  })
  assert.equal(
    calls[3].url.pathname,
    '/api/v1/providers/a%2Fb/instances/stable-id',
  )
  assert.deepEqual(JSON.parse(String(calls[3].init?.body)), {
    instance_name: 'backup',
  })
  assert.equal(calls[0].url.pathname, '/api/v1/providers/a%2Fb/instances')
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)).model_ids, [])
  assert.equal(
    calls[1].url.pathname,
    '/api/v1/providers/a%2Fb/instances/name%20%401',
  )
  assert.deepEqual(JSON.parse(String(calls[1].init?.body)), {
    api_key: '',
    region: '',
  })
  assert.equal(calls[1].init?.method, 'PUT')
  assert.deepEqual(JSON.parse(String(calls[2].init?.body)), {
    model_type: 'ocr',
    model_id: '',
  })
})

test('writes RAGFlow model and instance lifecycle requests with an opaque ID and encoded model name', async (t) => {
  const calls: { method: string | undefined; path: string; body: unknown }[] =
    []
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      calls.push({
        method: init?.method,
        path: new URL(String(input)).pathname,
        body: JSON.parse(String(init?.body)),
      })
      return response(
        init?.method === 'POST'
          ? {
              ...model(17),
              name,
              instance_id: fixtureId(18),
              instance_name: 'primary',
              provider_name: 'Fixture',
              is_tools: true,
            }
          : true,
      )
    },
  )
  const id = fixtureId(17)
  const name = 'org/model name'
  const instances = '/api/v1/providers/Fixture/instances'
  const models = `${instances}/primary/models`
  await modelProvidersAPI.addModel('Fixture', 'primary', {
    model_name: name,
    model_types: ['chat', 'image2text'],
    max_tokens: 0,
    is_tools: true,
  })
  await modelProvidersAPI.setModelStatus('Fixture', 'primary', name, id, false)
  await modelProvidersAPI.deleteModel('Fixture', 'primary', name)
  await modelProvidersAPI.deleteInstance('Fixture', 'primary')
  await modelProvidersAPI.setDefault('chat', id)
  assert.deepEqual(calls, [
    {
      method: 'POST',
      path: models,
      body: {
        model_name: name,
        model_type: ['chat', 'image2text'],
        max_tokens: 0,
        extra: { is_tools: true },
      },
    },
    {
      method: 'PATCH',
      path: `${models}/org%2Fmodel%20name`,
      body: { model_id: id, status: 'inactive' },
    },
    { method: 'DELETE', path: models, body: { model_name: [name] } },
    { method: 'DELETE', path: instances, body: { instances: ['primary'] } },
    {
      method: 'PATCH',
      path: '/api/v1/models/default',
      body: { model_id: id, model_type: 'chat' },
    },
  ])
})

test('reads configured defaults with the upstream enable flag and omits unset slots', async (t) => {
  const configured = {
    model_type: 'chat',
    model_id: fixtureId(18),
    model_provider: 'Fixture',
    model_instance: 'primary',
    model_name: 'owned-model',
    enable: false,
  }
  let models: unknown[] = [configured]
  t.mock.method(globalThis, 'fetch', async () => response({ models }))
  assert.deepEqual(await modelProvidersAPI.defaults(), models)
  models = []
  assert.deepEqual(await modelProvidersAPI.defaults(), [])
  models = [{ ...configured, model_id: 18 }]
  await assert.rejects(modelProvidersAPI.defaults(), APIError)
})

test('Agent image input follows the selected model rather than provider tags', () => {
  const rows = projectTenantModels([
    { ...model(1), model_types: ['chat'] },
    { ...model(2), model_types: ['chat', 'image2text'] },
    { ...model(3), model_types: ['image2text'], effective_status: 'inactive' },
  ] as Parameters<typeof projectTenantModels>[0])
  assert.equal(
    hasSelectedModelCapability(rows, fixtureId(1), 'image2text'),
    false,
  )
  assert.equal(
    hasSelectedModelCapability(rows, fixtureId(2), 'image2text'),
    true,
  )
  assert.equal(
    hasSelectedModelCapability(rows, fixtureId(3), 'image2text'),
    false,
  )
  assert.equal(
    hasSelectedModelCapability(rows, 'same@Provider', 'image2text'),
    false,
  )
})

test('an Agent is told its tools go unused only when the selected model is registered without tool calling', () => {
  const rows = projectTenantModels([
    { ...model(1), model_types: ['chat'], is_tools: false },
    { ...model(2), model_types: ['chat'], is_tools: true },
    {
      ...model(3),
      model_types: ['chat'],
      is_tools: false,
      effective_status: 'inactive',
    },
  ] as Parameters<typeof projectTenantModels>[0])
  assert.equal(selectedModelToolSupport(rows, fixtureId(1)), false)
  assert.equal(selectedModelToolSupport(rows, fixtureId(2)), true)
  // Nothing is said about a model this list cannot place: one that is no
  // longer usable, the workspace default, a name that fits several.
  assert.equal(selectedModelToolSupport(rows, fixtureId(3)), undefined)
  assert.equal(selectedModelToolSupport(rows, ''), undefined)
  assert.equal(selectedModelToolSupport(rows, 'same@Provider'), undefined)
})

test('connection sends a read-only typed candidate and rejects malformed verification receipts', async (t) => {
  let wire: unknown = {
    verified: true,
    model_name: 'custom',
    model_type: 'chat',
  }
  const calls: { url: string; body: unknown }[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(input), body: JSON.parse(String(init?.body)) })
      return response(wire)
    },
  )
  const candidate = {
    api_key: 'synthetic',
    base_url: 'https://api.siliconflow.com/v1',
    region: 'intl',
    model_ids: [],
    custom_model: {
      model_name: 'custom',
      model_types: ['chat'] as ['chat'],
      max_tokens: 0,
      is_tools: false,
    },
  }
  assert.deepEqual(
    await modelProvidersAPI.verifyConnection('a/b', candidate),
    wire,
  )
  assert.equal(
    new URL(calls[0].url).pathname,
    '/api/v1/providers/a%2Fb/connection',
  )
  assert.deepEqual(calls[0].body, candidate)
  for (wire of [
    null,
    true,
    {},
    { verified: false, model_name: 'custom', model_type: 'chat' },
    { verified: true, model_name: '', model_type: 'chat' },
    { verified: true, model_name: 'custom', model_type: 'invalid' },
  ])
    await assert.rejects(modelProvidersAPI.verifyConnection('a/b', candidate))
})

test('checks the saved instance without sending a credential and requires a verified model', async (t) => {
  let wire: unknown = {
    verified: true,
    model_name: 'custom',
    model_type: 'chat',
  }
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      assert.equal(
        new URL(String(input)).pathname,
        '/api/v1/providers/a%2Fb/instances/stable-id/connection',
      )
      assert.equal(init?.method, 'GET')
      assert.ok(!init?.body)
      return response(wire)
    },
  )
  assert.deepEqual(
    await modelProvidersAPI.verifyInstance('a/b', 'stable-id'),
    wire,
  )
  wire = { verified: false }
  await assert.rejects(modelProvidersAPI.verifyInstance('a/b', 'stable-id'))
})

test('discovers paginated candidates using body-only credentials, stable names and strict metadata', async (t) => {
  const calls: { url: URL; init?: RequestInit }[] = []
  const item = {
    model_name: 'stable-voice-id',
    display_name: 'Readable voice',
    model_types: ['tts'],
    max_tokens: 0,
    is_tools: false,
    features: [],
    source: 'remote',
    id: 99,
    status: 'active',
  }
  let wire: unknown = { items: [item], total: 101, page: 2, page_size: 100 }
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: new URL(String(input)), init })
      return response(wire)
    },
  )
  const input = { api_key: 'synthetic-private-token', base_url: '', region: '' }
  const data = await modelProvidersAPI.discoverModels('Fish Audio', input, 2)
  assert.equal(data.items[0].model_name, 'stable-voice-id')
  assert.equal(data.items[0].display_name, 'Readable voice')
  assert.equal(data.items[0].max_tokens, 0)
  assert.equal('id' in data.items[0], false)
  assert.equal('status' in data.items[0], false)
  assert.equal(
    calls[0].url.pathname,
    '/api/v1/providers/Fish%20Audio/models/discovery',
  )
  assert.deepEqual(
    [...calls[0].url.searchParams],
    [
      ['page', '2'],
      ['page_size', '100'],
    ],
  )
  assert.equal(calls[0].init?.method, 'POST')
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), input)
  for (wire of [
    { items: [item], total: 1, page: 1, page_size: 100 },
    { items: [item], total: 102, page: 2, page_size: 100 },
    {
      items: [{ ...item, max_tokens: -1 }],
      total: 101,
      page: 2,
      page_size: 100,
    },
    {
      items: [{ ...item, model_types: [] }],
      total: 101,
      page: 2,
      page_size: 100,
    },
    {
      items: [{ ...item, source: 'registered' }],
      total: 101,
      page: 2,
      page_size: 100,
    },
    {
      items: [{ ...item, model_name: ' stable-id ' }],
      total: 101,
      page: 2,
      page_size: 100,
    },
    { items: [item, item], total: 102, page: 2, page_size: 100 },
  ])
    await assert.rejects(
      modelProvidersAPI.discoverModels('Fish Audio', input, 2),
    )
})

test('does not deliver discovery from a previous owner or cancelled request', async (t) => {
  apiClient.setAuthToken('discovery-owner-a')
  const controller = new AbortController()
  t.after(() => apiClient.setAuthToken(null))
  t.mock.method(globalThis, 'fetch', async () => {
    apiClient.setAuthToken('discovery-owner-b')
    controller.abort()
    return response({ items: [], total: 0, page: 1, page_size: 100 })
  })
  await assert.rejects(
    modelProvidersAPI.discoverModels(
      'Ollama',
      { api_key: '', base_url: '', region: '' },
      1,
      controller.signal,
    ),
  )
})

test('reads the static catalog without tenant IDs, encoding an exact UTF-8 alias as one segment', async (t) => {
  const alias = 'aa?aa>中文/模型a'
  const item = {
    name: 'org/model',
    alias: [alias],
    model_types: ['audio_generation'],
    context_length: 0,
    max_output: 0,
    providers: [
      {
        provider_name: 'SILICONFLOW',
        region: 'intl',
        model_name: alias,
        model_types: ['audio_generation'],
        context_length: 0,
        max_output: 0,
        is_tools: false,
      },
    ],
  }
  let count = 0
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string, init?: RequestInit) => {
      assert.equal(init?.method, 'GET')
      assert.ok(!init?.body)
      if (!count++) {
        assert.equal(new URL(url).pathname, '/api/v1/all-models')
        return Response.json({ code: 0, data: [item], total: 1 })
      }
      assert.equal(
        new URL(url).pathname,
        '/api/v1/all-models/YWE%2FYWE%2B5Lit5paHL%2BaooeWei2E%3D',
      )
      return response(item)
    },
  )
  assert.deepEqual(await modelProvidersAPI.catalog('', ''), [item])
  assert.deepEqual(await modelProvidersAPI.catalogDetail('', '', alias), item)
  assert.equal(count, 2)
})

test('rejects partial catalogs, conflicting aliases and wrong scopes before showing a result', async (t) => {
  const row = { name: 'one', alias: ['other'], model_types: ['chat'] }
  const replies = [
    Response.json({ code: 0, data: [row], total: 2 }),
    Response.json({
      code: 0,
      data: [row, { name: 'Other', model_types: ['tts'] }],
      total: 2,
    }),
    response(row),
    response({
      ...row,
      provider_name: 'SILICONFLOW',
      region: 'cn',
      context_length: 0,
      max_output: 0,
      is_tools: false,
    }),
  ]
  t.mock.method(globalThis, 'fetch', async () => replies.shift())
  await assert.rejects(modelProvidersAPI.catalog('', ''), APIError)
  await assert.rejects(modelProvidersAPI.catalog('', ''), APIError)
  await assert.rejects(
    modelProvidersAPI.catalogDetail('', '', 'absent'),
    APIError,
  )
  await assert.rejects(
    modelProvidersAPI.catalogDetail('SILICONFLOW', 'intl', 'one'),
    APIError,
  )
})

test('catalog requests use provider windows and output ceilings without old spellings', async (t) => {
  const provider = 'SILICONFLOW'
  const name = 'org/Model'
  const preset = {
    model_name: name,
    model_types: ['chat'],
    is_tools: true,
    context_length: 200000,
    max_output: 64000,
  }
  const row = {
    name,
    alias: [],
    model_types: ['chat'],
    is_tools: true,
    context_length: 200000,
    max_output: 64000,
  }
  const detail = { ...row, provider_name: provider, region: 'cn' }
  const replies = [
    response({ items: [preset], total: 1, page: 1, page_size: 100 }),
    response(detail),
    ...['max_tokens', 'max_completion_tokens', 'content_length'].map((key) =>
      Response.json({ code: 0, data: [{ ...row, [key]: 2048 }], total: 1 }),
    ),
  ]
  t.mock.method(globalThis, 'fetch', async () => replies.shift())
  assert.deepEqual(await modelProvidersAPI.catalog(provider, 'cn'), [row])
  assert.deepEqual(
    await modelProvidersAPI.catalogDetail(provider, 'cn', name),
    detail,
  )
  for (let index = 0; index < 3; index++)
    await assert.rejects(modelProvidersAPI.catalog('', ''), APIError)
  assert.equal(replies.length, 0)
})

test('instance tasks use the encoded stable identity and only return validated task summaries', async (t) => {
  const summary = { task_id: 'job-1', status: 'queued' }
  let data: unknown = [{ ...summary, private: 'private' }]
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      assert.equal(
        new URL(String(input)).pathname,
        '/api/v1/providers/a%2Fb/instances/stable%20id/tasks',
      )
      assert.equal(init?.method, 'GET')
      assert.equal(init?.cache, 'no-store')
      return response(data)
    },
  )
  const read = () => modelProvidersAPI.instanceTasks('a/b', 'stable id')
  assert.deepEqual(await read(), [summary])
  data = []
  assert.deepEqual(await read(), [])
  for (data of [
    null,
    {},
    [summary, summary],
    [{ ...summary, status: 'unknown' }],
    [{ ...summary, task_id: '<script>' }],
  ]) {
    await assert.rejects(read(), APIError)
  }
})

test('tenant model names with embedded @ remain labels and default updates use only IDs', async (t) => {
  const items = ['llama@q8_0', 'model@a@b|x'].map((name, i) => ({
    ...model(i + 1),
    name,
  }))
  const writes: unknown[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      const path = new URL(String(input), 'https://fixture.test').pathname
      if (path === '/api/v1/models')
        return response({ items, total: 2, page: 1, page_size: 100 })
      assert.equal(path, '/api/v1/models/default')
      assert.equal(init?.method, 'PATCH')
      writes.push(JSON.parse(String(init?.body)))
      return response(true)
    },
  )
  const configured = await llmAPI.getMyLLMs()
  for (const item of items) {
    const selected = configured.Provider.llm.find(
      (row) => row.label === item.name,
    )
    assert.equal(selected?.reference, item.id)
    await modelProvidersAPI.setDefault('chat', selected!.reference!)
  }
  assert.deepEqual(
    writes,
    items.map((item) => ({ model_type: 'chat', model_id: item.id })),
  )
})

test('reserves a name, probes a selected ID and edits the same registration without credential fields', async (t) => {
  const registration = {
    ...model(17),
    name: 'group/a',
    instance_id: fixtureId(19),
    extra: { verify: 'unknown' },
  }
  const input = {
    model_name: registration.name,
    model_types: ['chat', 'image2text'] as ['chat', 'image2text'],
    max_tokens: 0,
    is_tools: false,
  }
  const draft = {
    ...registration,
    id: registration.instance_id,
    has_api_key: false,
    region: '',
    base_url: '',
    status: 'inactive',
  }
  const calls: Array<{ path: string; method?: string; body?: unknown }> = []
  let reply: unknown = draft
  t.mock.method(
    globalThis,
    'fetch',
    async (url: URL | string | Request, init?: RequestInit) => {
      const u = new URL(String(url))
      calls.push({
        path: u.pathname + u.search,
        method: init?.method,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      })
      return response(reply)
    },
  )
  const reserve = () =>
    modelProvidersAPI.createDraft('Provider', draft.instance_name)
  assert.equal((await reserve()).id, draft.id)
  assert.deepEqual(calls[0].body, { instance_name: draft.instance_name })
  reply = { ...draft, status: 'active' }
  await assert.rejects(reserve())
  const verify = () =>
    modelProvidersAPI.verifyInstance('Provider', draft.id, {
      id: registration.id,
      name: registration.name,
      model_types: input.model_types,
    })
  reply = { verified: true, model_name: 'wrong row', model_type: 'chat' }
  await assert.rejects(verify())
  reply = {
    verified: true,
    model_name: registration.name,
    model_type: 'image2text',
  }
  assert.equal((await verify()).model_type, 'image2text')
  reply = {
    verified: true,
    model_name: registration.name,
    model_type: 'embedding',
  }
  await assert.rejects(verify(), APIError)
  reply = { verified: true, model_name: registration.name, model_type: 'chat' }
  await verify()
  assert.deepEqual(calls.at(-1), {
    path: `/api/v1/providers/Provider/instances/${draft.id}/connection?model_id=${registration.id}`,
    method: 'GET',
    body: undefined,
  })
  const save = () =>
    modelProvidersAPI.editModel('Provider', draft.id, registration.id, input)
  reply = { ...registration, id: fixtureId(1) }
  await assert.rejects(save())
  reply = registration
  assert.equal((await save()).id, registration.id)
  assert.deepEqual(calls.at(-1), {
    path: `/api/v1/providers/Provider/instances/${draft.id}/models/group%2Fa`,
    method: 'PATCH',
    body: {
      model_id: registration.id,
      model_type: input.model_types,
      max_tokens: 0,
      extra: { is_tools: false },
    },
  })
  reply = null
  await modelProvidersAPI.deleteModel('Provider', draft.id, ['group/a', 'b'])
  assert.deepEqual(calls.at(-1)?.body, { model_name: ['group/a', 'b'] })
})

test('normalizes incoming vision and asr without changing stored defaults or conflating speech output', async (t) => {
  const calls: unknown[] = []
  const types = ['chat', 'vision', 'asr', 'tts', 'ocr']
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        calls.push(JSON.parse(String(init.body)))
        return response(true)
      }
      if (new URL(String(input)).pathname.endsWith('/default'))
        return response({
          models: types.map((type, i) => ({
            model_type: type,
            model_id: fixtureId(i),
            model_provider: 'A',
            model_instance: 'i',
            model_name: 'm',
            enable: true,
          })),
        })
      return response({
        items: [{ ...model(1), model_types: types }],
        total: 1,
        page: 1,
        page_size: 100,
      })
    },
  )
  const canonical = ['chat', 'image2text', 'speech2text', 'tts', 'ocr']
  assert.deepEqual((await modelProvidersAPI.models())[0].model_types, canonical)
  const defaults = await modelProvidersAPI.defaults()
  assert.deepEqual(
    defaults.map((m) => m.model_type),
    canonical,
  )
  for (const item of defaults)
    await modelProvidersAPI.setDefault(item.model_type, item.model_id)
  assert.deepEqual(
    calls,
    canonical.map((model_type, i) => ({ model_type, model_id: fixtureId(i) })),
  )
  types.push('image2text')
  await assert.rejects(modelProvidersAPI.defaults(), APIError)
  await assert.rejects(modelProvidersAPI.models(), APIError)
})

test('built-in embedding choices are opt-in and never written as registered IDs', async (t) => {
  const choice = {
    model_type: 'embedding',
    model_provider: 'Builtin',
    model_instance: 'default',
    model_name: 'org/embed @rev',
  }
  const row = { ...choice, model_id: '', enable: true }
  let candidates: unknown[] = [row]
  const calls: { url: URL; init?: RequestInit }[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: new URL(String(input)), init })
      return response({ models: [row], builtin_models: candidates })
    },
  )
  assert.deepEqual(await modelProvidersAPI.defaultSelections(), {
    models: [row],
    builtin_models: [row],
  })
  assert.equal(calls[0].url.searchParams.get('include_builtin'), 'true')
  await modelProvidersAPI.setBuiltinEmbedding(choice.model_name)
  assert.equal(calls[1].init?.method, 'PATCH')
  assert.equal(calls[1].url.pathname, '/api/v1/models/default')
  assert.deepEqual(JSON.parse(String(calls[1].init?.body)), choice)
  for (const invalid of [
    [row, row],
    [{ ...row, model_id: fixtureId(10) }],
    [{ ...row, enable: false }],
    [{ ...row, model_type: 'chat' }],
    [{ ...row, model_instance: 'other' }],
  ]) {
    candidates = invalid
    await assert.rejects(modelProvidersAPI.defaultSelections(), APIError)
  }
})

test('requires a complete per-model verification receipt for explicit selections', async (t) => {
  const model = (model_name: string) => ({
    model_name,
    model_types: ['chat'] as ['chat'],
    max_tokens: 0,
    is_tools: false,
  })
  const candidate = {
    api_key: 'fixture',
    base_url: '',
    region: '',
    model_ids: [],
    custom_models: [model('first'), model('second')],
  }
  const success = { verified: true, model_name: 'second', model_type: 'chat' }
  const failure = {
    verified: false,
    model_name: 'first',
    model_type: 'chat',
    attempted: true,
    reason: 'timeout',
  }
  let wire: unknown = { ...success, results: [failure, success] }
  t.mock.method(globalThis, 'fetch', async () => response(wire))
  const verify = () => modelProvidersAPI.verifyConnection('Provider', candidate)
  assert.deepEqual(await verify(), wire)
  for (wire of [
    success,
    { ...success, results: [failure] },
    { ...success, results: [success, success] },
    { ...success, model_name: 'first', results: [failure, success] },
    { ...success, results: [{ ...failure, model_name: 'other' }, success] },
    { ...success, results: [{ ...failure, reason: 'private' }, success] },
    {
      ...success,
      results: [{ ...failure, model_type: 'speech2text' }, success],
    },
  ])
    await assert.rejects(verify(), APIError)
})

test('binds same-name connection checks to the selected registration with no credentials or request body', async (t) => {
  const paths: string[] = []
  const first = fixtureId(501)
  const second = fixtureId(502)
  const check = (registration: number, instance: string) =>
    modelProvidersAPI.verifyInstance('Provider', instance, {
      id: fixtureId(registration),
      name: 'shared',
      model_types: ['chat'],
    })
  t.mock.method(
    globalThis,
    'fetch',
    async (input: URL | string | Request, init?: RequestInit) => {
      const url = new URL(String(input))
      assert.equal(init?.method, 'GET')
      assert.equal(init?.body, undefined)
      assert.equal(init?.cache, 'no-store')
      paths.push(url.pathname + url.search)
      return response({
        verified: true,
        model_name: 'shared',
        model_type: paths.length === 2 ? 'embedding' : 'chat',
      })
    },
  )
  await check(31, first)
  await assert.rejects(check(32, second))
  await check(32, second)
  assert.deepEqual(paths, [
    `/api/v1/providers/Provider/instances/${first}/connection?model_id=${fixtureId(31)}`,
    `/api/v1/providers/Provider/instances/${second}/connection?model_id=${fixtureId(32)}`,
    `/api/v1/providers/Provider/instances/${second}/connection?model_id=${fixtureId(32)}`,
  ])
})

test('registered OCR models send only selected settings and require confirmed values', async (t) => {
  const extra = {
    somark_enable_table_image: false,
    somark_enable_image_understanding: false,
    somark_image_format: 'base64' as const,
  }
  const payload = {
    ...extra,
    verify: 'success',
    somark_api_key: 'must-never-be-sent',
    opaque: 'ignore',
  }
  const registered = {
    ...model(12),
    provider_name: 'SoMark',
    model_types: ['ocr'],
    extra: { ...payload, is_tools: false },
  }
  const declaration = {
    model_name: registered.name,
    model_types: ['ocr' as const],
    max_tokens: 0,
    is_tools: false,
    extra: payload,
  }
  const calls: Record<string, unknown>[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (_input: string | Request | URL, init?: RequestInit) => {
      calls.push(JSON.parse(String(init?.body)))
      return response(registered)
    },
  )
  const created = await modelProvidersAPI.addModel(
    'SoMark',
    registered.instance_id,
    declaration,
  )
  assert.deepEqual(created.extra, {
    ...extra,
    is_tools: false,
    verify: 'success',
  })
  const edited = await modelProvidersAPI.editModel(
    'SoMark',
    registered.instance_id,
    created.id,
    declaration,
  )
  assert.deepEqual(edited.extra, created.extra)
  assert.equal(calls.length, 2)
  for (const call of calls)
    assert.deepEqual(call.extra, { ...extra, is_tools: false })
  registered.extra.somark_enable_table_image = true
  await assert.rejects(
    modelProvidersAPI.editModel(
      'SoMark',
      registered.instance_id,
      created.id,
      declaration,
    ),
  )
})

test('only accepts inactive unclassified inventory rows and never projects them as selectable models', () => {
  const candidate = { ...model(7), model_types: [] }
  assert.equal(tenantModelSchema.safeParse(candidate).success, false)
  const unclassified = tenantModelSchema.parse({
    ...candidate,
    effective_status: 'inactive',
  })
  const active = tenantModelSchema.parse(model(8))
  assert.deepEqual(
    projectTenantModels([unclassified, active]).Provider.llm.map(
      (item) => item.id,
    ),
    [active.id, active.id],
  )
  assert.equal(
    tenantModelSchema.safeParse({
      ...unclassified,
      model_types: ['chat', 'future'],
    }).success,
    false,
  )
})
