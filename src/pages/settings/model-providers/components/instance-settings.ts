import type { InstanceUpdate, ModelInstance } from '@/api/llm-provider-types'
import { buildOpenDataLoaderParams } from './api-key-modal-utils'
import {
  buildPaddleOCRParams,
  DEFAULT_PADDLEOCR_ALGORITHM,
  PADDLEOCR_ALGORITHMS,
} from './paddleocr-config'
import { createProviderDraft, getProviderFields } from './provider-form-schema'

interface Field {
  name: string
  label: string
  kind?: 'secret' | 'url' | 'number' | 'toggle' | 'select'
  values?: readonly string[]
  initial?: string
}
type Draft = Record<string, string>
export interface SettingsEdit {
  fields: Field[]
  values: Draft
}

const secret = (name: string, label = 'apiKey'): Field => ({
  name,
  label,
  kind: 'secret',
})
const server = (name: string, label = 'apiServer'): Field => ({
  name,
  label,
  kind: 'url',
})
const genericKey = secret('api_key')
const minerBackend = getProviderFields(
  'MinerU',
  createProviderDraft('MinerU'),
).find(({ name }) => name === 'mineruBackend')

function settingsFields(instance: ModelInstance): Field[] {
  switch (instance.provider_name) {
    case 'Tencent Cloud':
      return [
        secret('TencentCloud_sid', 'secretId'),
        secret('TencentCloud_sk', 'secretKey'),
      ]
    case 'BaiduYiyan':
      // Current OpenAI-compatible accounts take a single raw key. Only an
      // existing paired credential should be replaced with another pair.
      return instance.provider_settings?.has_access_id
        ? [secret('yiyan_ak', 'accessId'), secret('yiyan_sk', 'secretKey')]
        : []
    case 'XunFei Spark':
      if (!instance.provider_settings?.has_speech_credentials)
        return [genericKey]
      return [
        secret('spark_api_password', 'apiPassword'),
        { name: 'spark_app_id', label: 'appId' },
        secret('spark_api_key'),
        secret('spark_api_secret', 'apiSecret'),
      ]
    case 'Fish Audio':
      return [
        secret('fish_audio_ak'),
        { name: 'fish_audio_refid', label: 'referenceId' },
      ]
    case 'Azure-OpenAI':
      return [genericKey, { name: 'api_version', label: 'apiVersion' }]
    case 'MiniMax':
      return [genericKey, { name: 'group_id', label: 'groupId' }]
    case 'OpenRouter':
      return [genericKey, { name: 'provider_order', label: 'providerOrder' }]
    case 'MinerU':
      return [
        server('mineru_apiserver'),
        {
          name: 'mineru_backend',
          label: 'backend',
          kind: 'select',
          initial: 'pipeline',
          values:
            minerBackend?.kind === 'select'
              ? minerBackend.options.map((option) => option.value)
              : [],
        },
        { name: 'mineru_output_dir', label: 'outputDir' },
        server('mineru_server_url', 'serverUrl'),
        {
          name: 'mineru_delete_output',
          label: 'deleteOutput',
          kind: 'toggle',
          initial: '1',
        },
      ]
    case 'OpenDataLoader':
      return [
        server('opendataloader_apiserver'),
        {
          name: 'opendataloader_timeout',
          label: 'timeout',
          kind: 'number',
          initial: '600',
        },
        secret('opendataloader_api_key'),
      ]
    case 'PaddleOCR':
      return [
        server('paddleocr_api_url'),
        {
          name: 'paddleocr_algorithm',
          label: 'algorithm',
          kind: 'select',
          initial: DEFAULT_PADDLEOCR_ALGORITHM,
          values: PADDLEOCR_ALGORITHMS,
        },
        secret('paddleocr_access_token', 'accessToken'),
      ]
    default:
      return []
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Only an unsaved local draft can populate secret fields. */
function stagedSettings(credential: string): Record<string, unknown> {
  if (!credential.trim().startsWith('{')) return { api_key: credential }
  try {
    const parsed: unknown = JSON.parse(credential)
    if (record(parsed)) return record(parsed.api_key) ? parsed.api_key : parsed
  } catch {
    // A raw provider key can begin with a brace.
  }
  return { api_key: credential }
}

export function createSettingsEdit(
  instance: ModelInstance,
  staged?: string,
): SettingsEdit {
  const fields = settingsFields(instance)
  const saved: Record<string, unknown> = instance.provider_settings ?? {}
  const source = staged ? stagedSettings(staged) : saved
  const values: Draft = {}
  for (const field of fields) {
    let value = field.kind === 'secret' && !staged ? '' : source[field.name]
    if (field.name === 'paddleocr_api_url') {
      value =
        (!staged && instance.base_url) || source.paddleocr_base_url || value
    }
    values[field.name] =
      typeof value === 'boolean'
        ? value
          ? '1'
          : '0'
        : typeof value === 'string' && value !== ''
          ? value
          : (field.initial ?? '')
  }
  return { fields, values }
}

/** Retain typed fields while accepting fresh provider settings and credential layouts. */
export function refreshSettingsEdit(
  previous: ModelInstance,
  current: ModelInstance,
  edit: SettingsEdit,
) {
  const initial = createSettingsEdit(previous)
  const next = createSettingsEdit(current)
  const targetChanged =
    previous.base_url !== current.base_url ||
    previous.region !== current.region ||
    initial.fields.length !== next.fields.length ||
    next.fields.some(
      ({ name, kind }) =>
        !(name in initial.values) ||
        (kind === 'url' && initial.values[name] !== next.values[name]),
    )
  for (const { name, kind } of next.fields) {
    if (targetChanged && kind === 'secret') continue
    if (name in edit.values && edit.values[name] !== initial.values[name])
      next.values[name] = edit.values[name]
  }
  return { edit: next, targetChanged }
}

function safeEndpoint(value: string) {
  try {
    const endpoint = new URL(value)
    return (
      ['http:', 'https:'].includes(endpoint.protocol) &&
      !endpoint.username &&
      !endpoint.password &&
      !endpoint.search &&
      !endpoint.hash
    )
  } catch {
    return false
  }
}

export type SettingsChange = {
  credential?: string
  error?: 'replaceCredential' | 'endpointError' | 'invalidOptions'
  resetBaseUrl?: boolean
}

export function settingsChange(
  instance: ModelInstance,
  edit: SettingsEdit,
  changedEndpoint: boolean,
): SettingsChange {
  if (!edit.fields.length) return {}
  const provider = instance.provider_name
  const initial = createSettingsEdit(instance).values
  const values = Object.fromEntries(
    edit.fields.map(({ name }) => [name, edit.values[name].trim()]),
  )
  if (
    !changedEndpoint &&
    edit.fields.every(({ name }) => values[name] === initial[name])
  )
    return {}
  const missing = { error: 'replaceCredential' } as const
  const invalid = { error: 'invalidOptions' } as const
  for (const { kind, name, values: choices } of edit.fields) {
    const value = values[name]
    if (kind === 'url' && value && !safeEndpoint(value))
      return { error: 'endpointError' }
    if (kind === 'select' && !choices?.includes(value)) return invalid
  }
  const modelName = instance.instance_name
  if (provider === 'PaddleOCR') {
    const accessToken = values.paddleocr_access_token
    if (!accessToken && instance.provider_settings?.has_token) return missing
    const result = buildPaddleOCRParams({
      modelName,
      apiUrl: values.paddleocr_api_url,
      accessToken,
      algorithm: values.paddleocr_algorithm,
    })
    if (!result.ok)
      return result.error === 'jobTokenRequired' ? missing : invalid
    return {
      credential: JSON.stringify(result.params.api_key),
      resetBaseUrl: !!instance.base_url,
    }
  }
  if (provider === 'OpenDataLoader') {
    const apiKey = values.opendataloader_api_key
    if (!apiKey && instance.provider_settings?.has_token) return missing
    const timeout = Number(values.opendataloader_timeout)
    if (!Number.isSafeInteger(timeout) || timeout <= 0) return invalid
    const result = buildOpenDataLoaderParams({
      modelName,
      apiServer: values.opendataloader_apiserver,
      apiKey,
      timeout,
    })
    return result.ok
      ? { credential: JSON.stringify(result.params.api_key) }
      : invalid
  }
  const settings = Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== ''),
  )
  if (provider === 'MinerU') {
    if (!values.mineru_apiserver) return invalid
    if (values.mineru_backend !== 'vlm-http-client')
      delete settings.mineru_server_url
    return { credential: JSON.stringify({ api_key: settings }) }
  }
  if (provider === 'XunFei Spark') {
    if (!instance.provider_settings?.has_speech_credentials) {
      if (!values.api_key) return missing
      if (values.api_key.startsWith('{') || values.api_key.startsWith('['))
        return invalid
      return { credential: values.api_key }
    }
    const speech = ['spark_app_id', 'spark_api_key', 'spark_api_secret']
    if (!values.spark_api_password || speech.some((key) => !values[key]))
      return missing
  } else if (
    edit.fields.some(({ kind, name }) => kind === 'secret' && !values[name])
  )
    return missing
  return {
    credential:
      settings.api_key && Object.keys(settings).length === 1
        ? settings.api_key
        : JSON.stringify(settings),
  }
}

/** Only submit edited values. A refreshed server field must never become a
 * pending write, even when reopening a staged update. */
export function connectionUpdate(
  instance: ModelInstance,
  settings: SettingsChange,
  draft: {
    name?: string
    url?: string
    region?: string
    key: string
    voiceId: string
    activate: boolean
    clear: boolean
  },
): InstanceUpdate {
  const { name, url, key, voiceId } = draft
  const google = instance.provider_name === 'Google Cloud'
  const region = google ? draft.region?.trim() : draft.region
  const changes: InstanceUpdate = {}
  if (instance.status !== 'active' && draft.activate) changes.status = 'active'
  if (name !== undefined && name !== instance.instance_name)
    changes.instance_name = name
  if (region !== undefined && region !== instance.region)
    changes.region = region
  if (settings.resetBaseUrl) changes.base_url = ''
  else if (!google && url !== undefined && url !== instance.base_url)
    changes.base_url = url
  if (settings.credential) changes.api_key = settings.credential
  else if (key.trim()) {
    const mistralVoice =
      instance.provider_name === 'Mistral' &&
      voiceId.trim() &&
      !key.trimStart().startsWith('{')
    changes.api_key = mistralVoice
      ? JSON.stringify({ api_key: key.trim(), voice_id: voiceId.trim() })
      : google
        ? key.trim()
        : key
  }
  if (!google && draft.clear) changes.clear_api_key = true
  return changes
}
