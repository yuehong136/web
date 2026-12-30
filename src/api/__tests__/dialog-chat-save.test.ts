import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { defaultChatSettings } from '@/components/chat/chat-settings.constants'
import type { ChatSettings } from '@/components/chat/chat-settings.types'
import { settingsToDialogUpdate } from '@/hooks/chat-settings-payload'
import zhCN from '@/locales/zh-CN/chat'
import { createInitialConfig } from '@/pages/studio/create-app/constants'
import {
  normalizeDialogConfig,
  normalizeDialogSearchMode,
} from '@/pages/studio/create-app/data'
import { buildChatSaveRequest } from '@/pages/studio/create-app/save-payload'
import type { AppConfig } from '@/pages/studio/create-app/types'
import { dialogAPI } from '../dialog'
import { searchAPI } from '../search'

const knowledgeBlock = zhCN.chat.knowledgePrompt.block

interface ChatRequestBody {
  llm_id?: string
  dataset_ids: string[]
  search_mode?: unknown
  llm_setting: unknown
  prompt_config: {
    system: string
    parameters: { key: string; optional: boolean }[]
    empty_response: string
    reasoning?: boolean
    keyword?: boolean
  }
}

interface ChatCall {
  method: string | undefined
  url: URL
  body: ChatRequestBody
}

const mockChatsEndpoint = (
  t: TestContext,
  echoSearchMode: unknown = { type: 'dense' },
) => {
  const calls: ChatCall[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push({
      method: init.method,
      url: new URL(url),
      body: JSON.parse(String(init.body)) as ChatRequestBody,
    })
    return new Response(
      JSON.stringify({
        code: 0,
        data: {
          id: 'chat-1',
          dataset_ids: ['kb-1'],
          search_mode: echoSearchMode,
        },
      }),
      { headers: { 'Content-Type': 'application/json' } },
    )
  })
  return calls
}

const studioConfig = (overrides: Partial<AppConfig> = {}): AppConfig => ({
  ...createInitialConfig({ name: 'Support Bot' }),
  llm_id: 'qwen-plus@Tongyi-Qianwen',
  ...overrides,
})

test('a new Studio app with a dataset is created with a retrievable prompt and the documented search mode', async (t) => {
  const calls = mockChatsEndpoint(t)

  await dialogAPI.createChat(
    buildChatSaveRequest(studioConfig({ kb_ids: ['kb-1'] }), knowledgeBlock),
  )

  assert.equal(calls.length, 1)
  const [{ method, url, body }] = calls
  assert.equal(method, 'POST')
  assert.equal(url.pathname, '/api/v1/chats')
  assert.deepEqual(body.dataset_ids, ['kb-1'])
  assert.deepEqual(body.search_mode, { type: 'dense' })
  assert.ok(body.prompt_config.system.includes('{knowledge}'))
  assert.ok(body.prompt_config.system.endsWith(knowledgeBlock))
  assert.deepEqual(body.prompt_config.parameters, [
    { key: 'knowledge', optional: false },
    { key: 'date', optional: true },
  ])
  assert.equal(body.prompt_config.empty_response, '抱歉，我无法回答这个问题。')
  assert.equal('kb_ids' in body, false)
})

test('hybrid weights are sent as the documented shape and read back from the response', async (t) => {
  const searchMode = {
    type: 'hybrid' as const,
    weight_dense: 0.6,
    weight_sparse: 0.4,
  }
  const calls = mockChatsEndpoint(t, searchMode)

  const chat = await dialogAPI.updateChat(
    'chat-1',
    buildChatSaveRequest(
      studioConfig({ kb_ids: ['kb-1'], search_mode: searchMode }),
      knowledgeBlock,
    ),
  )

  const [{ method, url, body }] = calls
  assert.equal(method, 'PUT')
  assert.equal(url.pathname, '/api/v1/chats/chat-1')
  assert.deepEqual(body.search_mode, searchMode)
  assert.deepEqual(normalizeDialogSearchMode(chat.search_mode), searchMode)
})

test('an app without retrieval sources drops the knowledge block and parameter', async (t) => {
  const calls = mockChatsEndpoint(t)
  const initial = studioConfig()

  await dialogAPI.createChat(
    buildChatSaveRequest(
      {
        ...initial,
        systemPrompt: `${initial.systemPrompt}\n\n${knowledgeBlock}`,
        prompt_config: {
          ...initial.prompt_config,
          parameters: [
            { key: 'knowledge', optional: false },
            { key: 'user', optional: true },
          ],
        },
      },
      knowledgeBlock,
    ),
  )

  const [{ body }] = calls
  assert.deepEqual(body.dataset_ids, [])
  assert.equal(body.prompt_config.system, initial.systemPrompt)
  assert.deepEqual(body.prompt_config.parameters, [
    { key: 'user', optional: true },
    { key: 'date', optional: true },
  ])
  assert.equal(body.prompt_config.empty_response, '')
})

test('an app opened from the create dialog saves llm_setting as an object', async (t) => {
  const calls = mockChatsEndpoint(t)
  // The create dialog stores `llm_setting: {}`, so every generation switch loads disabled.
  const { config } = normalizeDialogConfig({
    name: 'Support Bot',
    llm_id: 'qwen-plus@Tongyi-Qianwen',
    llm_setting: {},
    kb_ids: ['kb-1'],
    prompt_config: { system: '你是一个智能助手，请提供有帮助的回答。' },
  })

  await dialogAPI.updateChat(
    'chat-1',
    buildChatSaveRequest(config, knowledgeBlock),
  )

  assert.deepEqual(calls[0].body.llm_setting, {})
  assert.ok(calls[0].body.prompt_config.system.endsWith(knowledgeBlock))
})

// The Explore chat settings panel after loading a chat without retrieval.
const exploreSettings = (
  overrides: Partial<ChatSettings> = {},
): ChatSettings => ({
  ...defaultChatSettings,
  name: 'Support Bot',
  systemPrompt: '你是一个智能助手，请提供有帮助的回答。',
  ...overrides,
})

const saveExploreSettings = (settings: ChatSettings) =>
  dialogAPI.updateChat(
    'chat-1',
    settingsToDialogUpdate(settings, knowledgeBlock),
  )

test('Explore settings that attach a dataset PUT a retrievable prompt', async (t) => {
  const calls = mockChatsEndpoint(t)
  const settings = exploreSettings({
    kbIds: ['kb-1'],
    variables: [
      { key: 'user', optional: true },
      { key: '', optional: false },
    ],
  })

  await saveExploreSettings(settings)

  assert.equal(calls.length, 1)
  const [{ method, url, body }] = calls
  assert.equal(method, 'PUT')
  assert.equal(url.pathname, '/api/v1/chats/chat-1')
  assert.deepEqual(body.dataset_ids, ['kb-1'])
  assert.equal(
    body.prompt_config.system,
    `${settings.systemPrompt}\n\n${knowledgeBlock}`,
  )
  assert.deepEqual(body.prompt_config.parameters, [
    { key: 'user', optional: true },
    { key: 'knowledge', optional: false },
  ])
})

test('Explore settings clear a description and an icon that were emptied', async (t) => {
  const calls = mockChatsEndpoint(t)

  await saveExploreSettings(exploreSettings({ description: '', icon: '' }))

  // The API keeps the value of a field that is left out.
  const body = calls[0].body as unknown as Record<string, unknown>
  assert.equal(body.description, '')
  assert.equal(body.icon, '')
})

test('Explore settings with only a Tavily key PUT a retrievable prompt', async (t) => {
  const calls = mockChatsEndpoint(t)

  await saveExploreSettings(exploreSettings({ tavilyApiKey: 'tvly-key' }))

  const [{ body }] = calls
  assert.deepEqual(body.dataset_ids, [])
  assert.ok(body.prompt_config.system.endsWith(knowledgeBlock))
  assert.deepEqual(body.prompt_config.parameters, [
    { key: 'knowledge', optional: false },
  ])
})

test('Explore settings keep an existing placeholder and knowledge variable as written', async (t) => {
  const calls = mockChatsEndpoint(t)

  await saveExploreSettings(
    exploreSettings({
      kbIds: ['kb-1'],
      systemPrompt: 'Answer only from {knowledge}.',
      variables: [{ key: 'knowledge', optional: true }],
    }),
  )

  const [{ body }] = calls
  assert.equal(body.prompt_config.system, 'Answer only from {knowledge}.')
  assert.deepEqual(body.prompt_config.parameters, [
    { key: 'knowledge', optional: true },
  ])
})

test('Explore settings without retrieval sources PUT the prompt and variables as edited', async (t) => {
  const calls = mockChatsEndpoint(t)
  // Unlike Studio, Explore keeps a block left over from an earlier retrieval save.
  const systemPrompt = `Be brief.\n\n${knowledgeBlock}`

  await saveExploreSettings(
    exploreSettings({
      systemPrompt,
      variables: [
        { key: 'knowledge', optional: false },
        { key: 'user', optional: true },
      ],
    }),
  )

  const [{ body }] = calls
  assert.deepEqual(body.dataset_ids, [])
  assert.equal(body.prompt_config.system, systemPrompt)
  assert.deepEqual(body.prompt_config.parameters, [
    { key: 'knowledge', optional: false },
    { key: 'user', optional: true },
  ])
})

const authorizedModels = {
  Fixture: {
    tags: 'LLM',
    llm: [
      { name: 'vision', type: 'image2text' as const, used_token: 0 },
      { name: 'text', type: 'chat' as const, used_token: 0 },
      {
        name: 'disabled',
        type: 'chat' as const,
        used_token: 0,
        status: '0' as const,
      },
      {
        name: 'unavailable',
        type: 'image2text' as const,
        used_token: 0,
        available: false,
      },
    ],
  },
  Other: {
    tags: 'LLM',
    llm: [{ name: 'vision', type: 'chat' as const, used_token: 0 }],
  },
}

test('both save serializers resolve authorized model types and preserve zero/false and parameter switches', async (t) => {
  const calls = mockChatsEndpoint(t)
  for (const [name, model_type] of [
    ['vision', 'image2text'],
    ['text', 'chat'],
  ]) {
    const config = studioConfig({ llm_id: `${name}@Fixture` })
    config.llm_setting = {
      temperature: 0,
      temperature_enabled: true,
      top_p: 0.9,
      top_p_enabled: false,
    }
    config.prompt_config.quote = false
    const studio = buildChatSaveRequest(
      config,
      knowledgeBlock,
      authorizedModels,
    )
    const explore = settingsToDialogUpdate(
      exploreSettings({
        llmId: `${name}@Fixture`,
        temperature: 0,
        temperatureEnabled: true,
        topPEnabled: false,
        presencePenaltyEnabled: false,
        frequencyPenaltyEnabled: false,
        maxTokensEnabled: false,
        quote: false,
      }),
      knowledgeBlock,
      authorizedModels,
    )
    await dialogAPI.createChat(studio)
    await dialogAPI.updateChat('chat-1', explore)
    for (const call of calls.slice(-2)) {
      assert.deepEqual(call.body.llm_setting, { temperature: 0, model_type })
      assert.equal(
        (call.body.prompt_config as { quote?: boolean }).quote,
        false,
      )
    }
  }
})

test('unknown, disabled, unavailable, wrong provider and ambiguous models cannot be serialized as chat', () => {
  for (const id of [
    'missing',
    'disabled@Fixture',
    'unavailable@Fixture',
    'vision@Missing',
    'vision',
  ]) {
    assert.throws(
      () =>
        buildChatSaveRequest(
          studioConfig({ llm_id: id }),
          knowledgeBlock,
          authorizedModels,
        ),
      /chat-model-unavailable/,
    )
    assert.throws(
      () =>
        settingsToDialogUpdate(
          exploreSettings({ llmId: id }),
          knowledgeBlock,
          authorizedModels,
        ),
      /chat-model-unavailable/,
    )
  }
  assert.equal(
    (
      buildChatSaveRequest(
        studioConfig({ llm_id: 'text' }),
        knowledgeBlock,
        authorizedModels,
      ).llm_setting as { model_type: string }
    ).model_type,
    'chat',
  )
})

test('explicit saves use one authorized registration for both the ID and modality while keeping legacy drafts intact', async (t) => {
  const calls = mockChatsEndpoint(t)
  const name = 'org/model@sha@q8_0'
  const rows = ['primary', 'second'].map((instance, index) => ({
    id: String(index + 1).repeat(32),
    reference: String(index + 1).repeat(32),
    instance_name: instance,
    name,
    type: index === 0 ? ('chat' as const) : ('image2text' as const),
    used_token: 0,
  }))
  const providers = { Provider: { tags: '', llm: rows } }
  for (const row of rows) {
    const ref = name + '@Provider#' + row.instance_name
    const studio = studioConfig({ llm_id: ref })
    const explore = exploreSettings({ llmId: ref })
    assert.equal(buildChatSaveRequest(studio, knowledgeBlock).llm_id, ref)
    assert.equal(settingsToDialogUpdate(explore, knowledgeBlock).llm_id, ref)
    await dialogAPI.createChat(
      buildChatSaveRequest(studio, knowledgeBlock, providers),
    )
    await dialogAPI.updateChat(
      'chat-1',
      settingsToDialogUpdate(explore, knowledgeBlock, providers),
    )
    for (const call of calls.slice(-2)) {
      assert.equal(call.body.llm_id, row.id)
      assert.equal(
        (call.body.llm_setting as { model_type: string }).model_type,
        row.type,
      )
      assert.ok(!JSON.stringify(call.body).includes(ref))
    }
    assert.equal(studio.llm_id, ref)
    assert.equal(explore.llmId, ref)
  }
})

test('chat writes never submit server-resolved model columns, including on clear', async (t) => {
  const calls = mockChatsEndpoint(t)
  const source = {
    name: 'Example',
    llm_id: 'chosen',
    rerank_id: 'rank',
    tenant_llm_id: 'old',
    tenant_rerank_id: 'other',
  }
  await dialogAPI.createChat(source)
  await dialogAPI.updateChat('chat-1', source)
  await dialogAPI.patchChat('chat-1', {
    ...source,
    llm_id: '',
    rerank_id: null,
  })
  assert.deepEqual(
    calls.map(({ method }) => method),
    ['POST', 'PUT', 'PATCH'],
  )
  for (const { method, body } of calls) {
    assert.deepEqual(
      body,
      method === 'PATCH'
        ? { name: 'Example', llm_id: '', rerank_id: null }
        : { name: 'Example', llm_id: 'chosen', rerank_id: 'rank' },
    )
  }
  assert.equal(source.tenant_llm_id, 'old')
})

test('saving apps excludes server-managed owner fields and retains the app image', async (t) => {
  const calls = mockChatsEndpoint(t)
  const app = {
    name: 'Notes',
    tenant_id: 'tenant',
    nickname: 'Library team',
    tenant_avatar: '/team.png',
  }
  await dialogAPI.updateChat('chat-1', app)
  await searchAPI.update({ ...app, search_id: 'search-1', avatar: '/app.png' })
  for (const { body } of calls) {
    assert.equal('tenant_id' in body, false)
    assert.equal('nickname' in body, false)
    assert.equal('tenant_avatar' in body, false)
  }
  assert.deepEqual(calls[1].body, { name: 'Notes', avatar: '/app.png' })
})

test('create preserves a supplied date definition without mutating editor or update payloads', async (t) => {
  const calls = mockChatsEndpoint(t)
  const prompt = {
    system: 'Today {date}',
    parameters: [{ key: 'topic', optional: false }],
  }
  const app = { name: 'Dated', prompt_config: prompt }
  await dialogAPI.createChat(app)
  await dialogAPI.createChat({
    ...app,
    prompt_config: {
      ...prompt,
      parameters: [{ key: 'date', optional: false }],
    },
  })
  await dialogAPI.createChat({ name: 'Default' })
  await dialogAPI.updateChat('chat-1', app)
  await dialogAPI.createChat({
    name: 'Sources',
    dataset_ids: ['kb-1'],
    prompt_config: { system: 'Use {knowledge}', parameters: [] },
  })
  assert.deepEqual(calls[4].body.prompt_config.parameters, [
    { key: 'knowledge', optional: false },
    { key: 'date', optional: true },
  ])
  assert.deepEqual(calls[0].body.prompt_config.parameters, [
    { key: 'topic', optional: false },
    { key: 'date', optional: true },
  ])
  assert.deepEqual(calls[1].body.prompt_config.parameters, [
    { key: 'date', optional: false },
  ])
  assert.equal('prompt_config' in calls[2].body, false)
  assert.deepEqual(calls[3].body.prompt_config, prompt)
  assert.deepEqual(prompt.parameters, [{ key: 'topic', optional: false }])
})

test('old app settings never restore retired controls on Studio or Explore updates', async (t) => {
  const calls = mockChatsEndpoint(t)
  const prompt = {
    keyword: true,
    reasoning: true,
    toc_enhance: true,
    use_kg: true,
    empty_response: 'Nothing found',
  }
  const { config } = normalizeDialogConfig({
    dataset_ids: ['kb-1'],
    prompt_config: prompt,
  })
  assert.ok(!('toc_enhance' in config.prompt_config))
  assert.ok(!('use_kg' in config.prompt_config))
  await dialogAPI.updateChat(
    'chat-1',
    buildChatSaveRequest(config, knowledgeBlock),
  )
  const stale = {
    ...exploreSettings({
      kbIds: ['kb-1'],
      keyword: true,
      reasoning: true,
      emptyResponse: '',
    }),
    useKnowledgeGraph: true,
    tocEnhance: true,
  }
  await saveExploreSettings(stale)
  assert.equal(calls.length, 2)
  for (const { body } of calls) {
    assert.deepEqual(body.dataset_ids, ['kb-1'])
    assert.ok(!('use_kg' in body.prompt_config))
    assert.ok(!('toc_enhance' in body.prompt_config))
    assert.equal(body.prompt_config.reasoning, true)
    assert.equal(body.prompt_config.keyword, true)
  }
  assert.equal(calls[0].body.prompt_config.empty_response, 'Nothing found')
  assert.equal(calls[1].body.prompt_config.empty_response, '')
})
