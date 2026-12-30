import { describe, expect, it } from 'vitest'
import { instanceSchema, type ModelInstance } from '@/api/llm-provider-types'
import {
  connectionUpdate,
  createSettingsEdit,
  refreshSettingsEdit,
  settingsChange,
} from '../instance-settings'

function instance(
  provider: string,
  settings?: ModelInstance['provider_settings'],
) {
  return instanceSchema.parse({
    id: 'connection',
    provider_id: 'source',
    provider_name: provider,
    instance_name: 'east',
    has_api_key: true,
    base_url: '',
    region: '',
    status: 'active',
    provider_settings: settings,
  })
}

describe('credential-preserving connection edits', () => {
  it('distinguishes untouched fields from explicit clears when building the update', () => {
    const current = {
      ...instance('OpenAI'),
      base_url: 'https://new.invalid',
      region: 'west',
    }
    const draft = { activate: false, clear: false, key: '', voiceId: '' }
    expect(connectionUpdate(current, {}, draft)).toEqual({})
    expect(
      connectionUpdate(
        current,
        {},
        {
          ...draft,
          name: 'east',
          url: '',
          region: '',
          clear: true,
        },
      ),
    ).toEqual({ base_url: '', region: '', clear_api_key: true })
    expect(
      connectionUpdate(
        current,
        { resetBaseUrl: true, credential: 'structured' },
        { ...draft, key: 'unstructured', url: 'https://custom.invalid' },
      ),
    ).toEqual({ api_key: 'structured', base_url: '' })
  })

  it('preserves provider-specific key and endpoint rules on update', () => {
    const draft = {
      activate: true,
      clear: false,
      key: ' sample ',
      voiceId: ' voice ',
    }
    expect(
      connectionUpdate(
        instance('Google Cloud'),
        {},
        {
          ...draft,
          clear: true,
          url: 'https://unused.invalid',
          region: '  europe-west1 ',
        },
      ),
    ).toEqual({ api_key: 'sample', region: 'europe-west1' })
    expect(
      connectionUpdate(
        { ...instance('Mistral'), status: 'inactive' },
        {},
        draft,
      ),
    ).toEqual({
      api_key: JSON.stringify({ api_key: 'sample', voice_id: 'voice' }),
      status: 'active',
    })
    const key = JSON.stringify({ api_key: 'existing', voice_id: 'saved' })
    expect(
      connectionUpdate(instance('Mistral'), {}, { ...draft, key }),
    ).toEqual({ api_key: key })
  })

  it('keeps only edited fields on refresh and never carries a replacement key across an address change', () => {
    const old = instance('Azure-OpenAI', { api_version: '2024-06-01' })
    const current = instance('Azure-OpenAI', { api_version: '2024-10-21' })
    const edit = createSettingsEdit(old)
    edit.values.api_key = 'replacement'
    const fresh = refreshSettingsEdit(old, current, edit)
    expect(fresh.edit.values).toEqual({
      api_key: 'replacement',
      api_version: '2024-10-21',
    })
    edit.values.api_version = '2025-01-01-preview'
    const moved = refreshSettingsEdit(
      old,
      { ...current, base_url: 'https://new.invalid' },
      edit,
    )
    expect(moved.targetChanged).toBe(true)
    expect(moved.edit.values).toEqual({
      api_key: '',
      api_version: '2025-01-01-preview',
    })
    expect(settingsChange(current, moved.edit, false)).toEqual({
      error: 'replaceCredential',
    })
  })
  it('keeps an unmodified private envelope, including a false delete switch and safe defaults', () => {
    const miner = instance('MinerU', {
      mineru_delete_output: false,
      mineru_apiserver: 'https://local.invalid',
    })
    const edit = createSettingsEdit(miner)
    expect(edit.values.mineru_delete_output).toBe('0')
    expect(edit.values.mineru_backend).toBe('pipeline')
    expect(settingsChange(miner, edit, false)).toEqual({})
    edit.values.mineru_backend = 'vlm-http-client'
    edit.values.mineru_server_url = 'https://worker.invalid'
    const changed = settingsChange(miner, edit, false)
    expect(JSON.parse(changed.credential!)).toEqual({
      api_key: {
        mineru_apiserver: 'https://local.invalid',
        mineru_server_url: 'https://worker.invalid',
        mineru_backend: 'vlm-http-client',
        mineru_delete_output: '0',
      },
    })
    expect(createSettingsEdit(miner, changed.credential)).toEqual(edit)
    expect(
      createSettingsEdit(instance('MinerU')).values.mineru_delete_output,
    ).toBe('1')
    expect(
      createSettingsEdit(instance('PaddleOCR')).values.paddleocr_algorithm,
    ).toBe('PaddleOCR-VL')
    expect(
      createSettingsEdit(instance('OpenDataLoader')).values
        .opendataloader_timeout,
    ).toBe('600')
  })

  it.each([
    ['Fish Audio', { fish_audio_refid: 'voice' }, { fish_audio_ak: 'new' }],
    [
      'Tencent Cloud',
      { has_secret_id: true },
      { TencentCloud_sid: 'id', TencentCloud_sk: 'new' },
    ],
    [
      'XunFei Spark',
      { spark_app_id: 'app', has_speech_credentials: true },
      {
        spark_api_password: 'replacement',
        spark_api_key: 'new',
        spark_api_secret: 'other',
      },
    ],
    [
      'BaiduYiyan',
      { has_access_id: true },
      { yiyan_ak: 'id', yiyan_sk: 'new' },
    ],
    ['MiniMax', { group_id: 'group' }, { api_key: 'new' }],
    ['OpenRouter', { provider_order: 'a,b' }, { api_key: 'new' }],
    ['Azure-OpenAI', { api_version: '2025-01-01' }, { api_key: 'new' }],
  ] as const)(
    'edits %s through its own fields and restores only the local staged replacement',
    (provider, saved, replacements) => {
      const model = instance(provider, {
        ...saved,
        api_key: 'private-value',
        unrelated: 'other',
      })
      const edit = createSettingsEdit(model)
      expect(JSON.stringify(edit)).not.toContain('private-value')
      expect(edit.values).not.toHaveProperty('unrelated')
      expect(settingsChange(model, edit, false)).toEqual({})
      expect(settingsChange(model, edit, true)).toEqual({
        error: 'replaceCredential',
      })
      Object.assign(edit.values, replacements)
      const changed = settingsChange(model, edit, false)
      expect(JSON.parse(changed.credential!)).toEqual(edit.values)
      expect(createSettingsEdit(model, changed.credential)).toEqual(edit)
      expect(createSettingsEdit(model)).not.toEqual(edit)
    },
  )

  it('never serializes partial secret pairs or a Google project as a replacement', () => {
    const tencent = instance('Tencent Cloud')
    const change = createSettingsEdit(tencent)
    change.values.TencentCloud_sid = 'id'
    expect(settingsChange(tencent, change, false)).toEqual({
      error: 'replaceCredential',
    })
    const spark = instance('XunFei Spark', { has_speech_credentials: true })
    const speech = createSettingsEdit(spark)
    speech.values.spark_api_password = 'replacement'
    expect(settingsChange(spark, speech, false)).toEqual({
      error: 'replaceCredential',
    })
    expect(
      createSettingsEdit(instance('Google Cloud', { has_project: true }))
        .fields,
    ).toEqual([])
    expect(createSettingsEdit(instance('BaiduYiyan')).fields).toEqual([])
  })

  it('stages Spark API keys only for the active chat instance', () => {
    const spark = instance('XunFei Spark')
    const edit = createSettingsEdit(spark)
    expect(Object.keys(edit.values)).toEqual(['api_key'])
    expect(settingsChange(spark, edit, false)).toEqual({})
    expect(settingsChange(spark, edit, true)).toEqual({
      error: 'replaceCredential',
    })
    edit.values.api_key = 'replacement'
    expect(settingsChange(spark, edit, false)).toEqual({
      credential: 'replacement',
    })
    expect(createSettingsEdit(spark, 'replacement')).toEqual(edit)
    edit.values.api_key = '{"spark_api_password":"old"}'
    expect(settingsChange(spark, edit, false)).toEqual({
      error: 'invalidOptions',
    })
  })

  it('validates OCR settings and requires fresh credentials for a changed endpoint', () => {
    const paddle = instance('PaddleOCR', {
      paddleocr_api_url: 'https://legacy.invalid/ocr',
      paddleocr_algorithm: 'PP-OCRv6',
      has_token: true,
    })
    const edit = createSettingsEdit(paddle)
    edit.values.paddleocr_api_url = 'https://user@local.invalid/custom'
    expect(settingsChange(paddle, edit, false)).toEqual({
      error: 'endpointError',
    })
    edit.values.paddleocr_api_url = 'https://local.invalid/custom'
    expect(settingsChange(paddle, edit, false)).toEqual({
      error: 'replaceCredential',
    })
    edit.values.paddleocr_access_token = 'new'
    expect(JSON.parse(settingsChange(paddle, edit, false).credential!)).toEqual(
      edit.values,
    )
    const loader = instance('OpenDataLoader', {
      opendataloader_apiserver: 'https://local.invalid',
      opendataloader_timeout: '60',
    })
    const next = createSettingsEdit(loader)
    next.values.opendataloader_timeout = '0'
    expect(settingsChange(loader, next, false)).toEqual({
      error: 'invalidOptions',
    })
    next.values.opendataloader_timeout = '75'
    expect(JSON.parse(settingsChange(loader, next, false).credential!)).toEqual(
      {
        opendataloader_apiserver: 'https://local.invalid',
        opendataloader_timeout: '75',
      },
    )
  })
})
