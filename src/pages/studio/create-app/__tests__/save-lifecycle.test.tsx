import { act, type SetStateAction } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from 'vitest'
import { dialogAPI } from '@/api/dialog'
import { toast } from '@/lib/toast'
import { setProductLanguage } from '@/locales/i18n'
import { dialogKeys } from '@/hooks/use-dialog-apps'
import { dialogToSettings, useChatSettings } from '@/hooks/use-chat-settings'
import { llmKeys } from '@/hooks/use-llm-request'
import { settingsToDialogUpdate } from '@/hooks/chat-settings-payload'
import { normalizeDialogConfig } from '../data'
import { createInitialConfig } from '../constants'
import { buildChatSaveRequest } from '../save-payload'
import { useCreateAppSave } from '../hooks/use-create-app-save'
import type { AppConfig } from '../types'

const fixture = () => ({
  ...createInitialConfig({ name: 'Test application' }),
  llm_id: 'model-1',
})
function response(config: AppConfig) {
  return {
    ...buildChatSaveRequest(config, ''),
    id: 'app-1',
    kb_ids: config.kb_ids,
  } as Awaited<ReturnType<typeof dialogAPI.getDetail>>
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
let root: Root
let container: HTMLDivElement
let client: QueryClient
let draft: AppConfig
let save!: ReturnType<typeof useCreateAppSave>
let setConfig: Mock<(value: SetStateAction<AppConfig>) => void>
let setId: Mock<(id: string) => void>
let setSaved: Mock<(config: AppConfig, id: string) => void>

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('zh-CN')
  vi.spyOn(toast, 'error').mockImplementation(() => 1)
  vi.spyOn(toast, 'success').mockImplementation(() => 1)
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  client.setQueryData(llmKeys.myLLMs(), {
    Fixture: {
      tags: 'LLM',
      llm: [
        { name: 'model-1', type: 'chat', used_token: 0 },
        { name: 'another-model', type: 'image2text', used_token: 0 },
      ],
    },
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  draft = fixture()
  setConfig = vi.fn((next: SetStateAction<AppConfig>) => {
    draft = typeof next === 'function' ? next(draft) : next
  })
  setId = vi.fn()
  setSaved = vi.fn()
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
async function mount(id: string | null = 'app-1') {
  function Harness() {
    save = useCreateAppSave({
      getConfig: () => draft,
      setConfig,
      currentDialogId: id,
      setCurrentDialogId: setId,
      setSavedConfig: setSaved,
    })
    return null
  }
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>,
    ),
  )
}

describe('Studio save and readback', () => {
  it('Explore reports an unavailable model without a rejected UI callback or HTTP write', async () => {
    const detail = response(draft)
    client.setQueryData(dialogKeys.detail('app-1'), detail)
    vi.spyOn(dialogAPI, 'getDetail').mockResolvedValue(detail)
    const update = vi.spyOn(dialogAPI, 'updateChat')
    let explore!: ReturnType<typeof useChatSettings>
    function ExploreHarness() {
      explore = useChatSettings('app-1')
      return null
    }
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <ExploreHarness />
        </QueryClientProvider>,
      ),
    )
    await act(async () => {
      expect(
        explore.saveSettings({ ...explore.settings, llmId: 'removed-model' }),
      ).toBeUndefined()
    })
    expect(update).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalled()
  })

  it('keeps model settings and Tavily credentials nested across Studio and Chat edits', () => {
    const source = fixture()
    source.prompt_config.tavily_api_key = 'fixture-only'
    source.llm_setting = { temperature: 0.25, temperature_enabled: true }
    const chat = dialogToSettings(response(source), '')
    const update = settingsToDialogUpdate(
      { ...chat, llmId: 'model-2', temperature: 0, tavilyApiKey: 'changed' },
      '',
    )
    expect(update).toMatchObject({
      llm_id: 'model-2',
      llm_setting: { temperature: 0 },
      prompt_config: { tavily_api_key: 'changed' },
    })
    expect(update).not.toHaveProperty('tavily_api_key')
    const { config } = normalizeDialogConfig({ ...response(source), ...update })
    const studio = buildChatSaveRequest(config, '')
    expect(studio).toMatchObject({
      llm_id: 'model-2',
      llm_setting: { temperature: 0 },
      prompt_config: { tavily_api_key: 'changed' },
    })
    expect(studio).not.toHaveProperty('temperature')
    expect(studio).not.toHaveProperty('tavily_api_key')
    expect(source.prompt_config.tavily_api_key).toBe('fixture-only')
  })

  it('keeps zeroes and leaves individual null settings disabled on both editors', () => {
    const values = {
      temperature: 0,
      top_p: 0,
      presence_penalty: 0,
      frequency_penalty: 0,
    }
    for (const setting of [
      values,
      { ...values, temperature: null, max_tokens: null },
      { presence_penalty: null, frequency_penalty: 0 },
      null,
    ]) {
      const expected = Object.fromEntries(
        Object.entries(setting ?? {}).filter(([, value]) => value != null),
      )
      const saved = { ...response(fixture()), llm_setting: setting }
      const studio = normalizeDialogConfig(saved)
      const explore = dialogToSettings(
        saved as unknown as Parameters<typeof dialogToSettings>[0],
        '',
      )
      expect(settingsToDialogUpdate(explore, '').llm_setting).toEqual(expected)
      expect(buildChatSaveRequest(studio.config, '').llm_setting).toEqual(
        expected,
      )
      expect(explore.generationPreset).toEqual(studio.matchedPreset)
    }
  })

  it('restores persisted parameter switches without treating zero as disabled', () => {
    const config = fixture()
    config.llm_setting = {
      temperature: 0,
      parameter: 'future-style',
      temperature_enabled: true,
      top_p_enabled: false,
    }
    const settings = dialogToSettings(response(config), '')
    expect(settings.generationPreset).toBe('custom')
    expect(settings.generationParameter).toBe('future-style')
    expect(settingsToDialogUpdate(settings, '').llm_setting).toEqual({
      temperature: 0,
      parameter: 'future-style',
    })
    expect(settings.temperature).toBe(0)
    expect(settings.temperatureEnabled).toBe(true)
    expect(settings.topPEnabled).toBe(false)
    expect(settings.presencePenaltyEnabled).toBe(false)
    expect(settings.frequencyPenaltyEnabled).toBe(false)
    expect(settings.maxTokensEnabled).toBe(false)
  })

  it('keeps nested retrieval settings private and preserves imported Top K on unrelated edits', () => {
    const source = {
      ...response(fixture()),
      top_k: 3000,
      top_n: 8,
      rerank_id: 'rank-A',
      tenant_rerank_id: 'stale',
      dataset_ids: ['kb-A'],
      kb_ids: ['kb-A'],
      meta_data_filter: {
        method: 'manual' as const,
        logic: 'and' as const,
        manual: [{ key: 'score', op: '>', value: 0 }],
      },
      prompt_config: {
        ...fixture().prompt_config,
        system: '{knowledge}',
        reference_metadata: { include: true, fields: ['score'] },
        parameters: [{ key: 'topic', optional: true }],
      },
    }
    const { config: a } = normalizeDialogConfig(source)
    const { config: b } = normalizeDialogConfig(source)
    a.kb_ids.push('kb-B')
    a.prompt_config.parameters[0].optional = false
    a.prompt_config.reference_metadata?.fields?.push('year')
    a.rerank_id = 'rank-B'
    a.top_k = 73
    a.top_n = 5
    const changed = buildChatSaveRequest(a, '')
    expect(changed).toMatchObject({
      dataset_ids: ['kb-A', 'kb-B'],
      top_k: 73,
      top_n: 5,
      rerank_id: 'rank-B',
    })
    expect(changed).not.toHaveProperty('tenant_rerank_id')
    b.description = 'Only a description'
    const studio = buildChatSaveRequest(b, '')
    const explore = settingsToDialogUpdate(dialogToSettings(source, ''), '')
    for (const saved of [studio, explore]) {
      expect(saved).toMatchObject({
        dataset_ids: ['kb-A'],
        top_k: 3000,
        top_n: 8,
        rerank_id: 'rank-A',
        meta_data_filter: source.meta_data_filter,
        prompt_config: {
          reference_metadata: { include: true, fields: ['score'] },
        },
      })
      expect(saved).not.toHaveProperty('tenant_rerank_id')
    }
    expect(b.prompt_config.parameters).toEqual([
      { key: 'topic', optional: true },
    ])
    expect(normalizeDialogConfig({}).config.top_k).toBe(1024)
  })

  it('round-trips Explore reference settings when saving an unrelated field', () => {
    const config = fixture()
    config.do_refer = '0'
    config.prompt_config.reference_metadata = { include: true, fields: [] }
    const settings = dialogToSettings(response(config), '')
    expect(settings.quote).toBe(false)
    expect(settings.referenceMetadata).toEqual({ include: true, fields: [] })
    expect(
      settingsToDialogUpdate({ ...settings, prologue: 'Updated' }, ''),
    ).toMatchObject({
      do_refer: '0',
      prompt_config: {
        prologue: 'Updated',
        reference_metadata: { include: true, fields: [] },
      },
    })
  })

  it('sends image2text from authorized metadata and rejects removed models before HTTP', async () => {
    draft.llm_id = 'another-model'
    draft.llm_setting = {
      temperature: 0,
      temperature_enabled: true,
      top_p_enabled: false,
    }
    const update = vi
      .spyOn(dialogAPI, 'updateChat')
      .mockResolvedValue(response(draft))
    vi.spyOn(dialogAPI, 'getDetail').mockImplementation(async () =>
      response(draft),
    )
    await mount()
    await act(async () => {
      await save.handleSave()
    })
    expect(update.mock.calls[0][1]).toMatchObject({
      llm_setting: { temperature: 0, model_type: 'image2text' },
    })
    expect(
      (update.mock.calls[0][1] as { llm_setting: object }).llm_setting,
    ).not.toHaveProperty('top_p')
    draft.llm_id = 'removed-model'
    await act(async () => {
      await save.handleSave()
    })
    expect(update).toHaveBeenCalledTimes(1)
    expect(toast.error).toHaveBeenCalled()
  })

  it('confirms readback before exposing a saved snapshot and updates domain cache', async () => {
    vi.spyOn(dialogAPI, 'updateChat').mockResolvedValue(response(draft))
    vi.spyOn(dialogAPI, 'getDetail').mockResolvedValue(response(draft))
    await mount()
    let result!: Awaited<ReturnType<typeof save.handleSave>>
    await act(async () => {
      result = await save.handleSave()
    })
    expect(result?.id).toBe('app-1')
    expect(save.saveStatus).toBe('saved')
    expect(setSaved).toHaveBeenCalledOnce()
    expect(client.getQueryData(dialogKeys.detail('app-1'))).toBeDefined()
  })
  it('deduplicates simultaneous save clicks', async () => {
    const pending = deferred<Awaited<ReturnType<typeof dialogAPI.updateChat>>>()
    const update = vi
      .spyOn(dialogAPI, 'updateChat')
      .mockReturnValue(pending.promise)
    vi.spyOn(dialogAPI, 'getDetail').mockResolvedValue(response(draft))
    await mount()
    let first!: Promise<unknown>, second!: Promise<unknown>
    await act(async () => {
      first = save.handleSave()
      second = save.handleSave()
    })
    expect(first).toBe(second)
    expect(update).toHaveBeenCalledOnce()
    await act(async () => {
      pending.resolve(response(draft))
      await first
    })
  })
  it('retains edits made while saving and confirms only the submitted snapshot', async () => {
    const submitted = structuredClone(draft)
    const pending = deferred<Awaited<ReturnType<typeof dialogAPI.updateChat>>>()
    vi.spyOn(dialogAPI, 'updateChat').mockReturnValue(pending.promise)
    vi.spyOn(dialogAPI, 'getDetail').mockResolvedValue(response(submitted))
    await mount()
    let task!: Promise<unknown>
    await act(async () => {
      task = save.handleSave()
    })
    draft = { ...draft, name: 'A newer edit' }
    await act(async () => {
      pending.resolve(response(submitted))
      await task
    })
    expect(draft.name).toBe('A newer edit')
    expect(setConfig).not.toHaveBeenCalled()
    expect(setSaved.mock.calls[0][0].name).toBe(submitted.name)
  })
  it('does not create a duplicate application after a failed readback', async () => {
    const create = vi
      .spyOn(dialogAPI, 'createChat')
      .mockResolvedValue(response(draft))
    const update = vi
      .spyOn(dialogAPI, 'updateChat')
      .mockResolvedValue(response(draft))
    vi.spyOn(dialogAPI, 'getDetail')
      .mockRejectedValueOnce(new Error('private details'))
      .mockResolvedValue(response(draft))
    await mount(null)
    await act(async () => {
      expect(await save.handleSave()).toBeNull()
    })
    expect(save.saveStatus).toBe('unconfirmed')
    expect(setId).toHaveBeenCalledWith('app-1')
    expect(setSaved).not.toHaveBeenCalled()
    await act(async () => {
      expect((await save.handleSave())?.id).toBe('app-1')
    })
    expect(create).toHaveBeenCalledOnce()
    expect(update).toHaveBeenCalledOnce()
    expect(toast.error).not.toHaveBeenCalledWith(
      expect.stringContaining('private details'),
    )
  })
  it('fails closed when returned configuration does not match the submitted one', async () => {
    vi.spyOn(dialogAPI, 'updateChat').mockResolvedValue(response(draft))
    vi.spyOn(dialogAPI, 'getDetail').mockResolvedValue(
      response({ ...draft, llm_id: 'another-model' }),
    )
    await mount()
    await act(async () => {
      expect(await save.handleSave()).toBeNull()
    })
    expect(save.saveStatus).toBe('unconfirmed')
    expect(setSaved).not.toHaveBeenCalled()
  })
  it('keeps the draft after a submission failure', async () => {
    vi.spyOn(dialogAPI, 'updateChat').mockRejectedValue(
      new Error('credential should not appear'),
    )
    const read = vi.spyOn(dialogAPI, 'getDetail')
    await mount()
    await act(async () => {
      expect(await save.handleSave()).toBeNull()
    })
    expect(save.saveStatus).toBe('failed')
    expect(read).not.toHaveBeenCalled()
    expect(setConfig).not.toHaveBeenCalled()
  })
  it('requires a name and model before making any request', async () => {
    const update = vi.spyOn(dialogAPI, 'updateChat')
    await mount()
    draft = { ...draft, llm_id: '' }
    await act(async () => {
      expect(await save.handleSave()).toBeNull()
    })
    draft = { ...fixture(), name: '  ' }
    await act(async () => {
      expect(await save.handleSave()).toBeNull()
    })
    expect(update).not.toHaveBeenCalled()
  })
})
