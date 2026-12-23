import { describe, expect, it } from 'vitest'
import type { GatewayCatalogModel, GatewayLog } from '@/api/model-gateway'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { usageText } from '../components/logs/log-row'
import { sampleModels } from '../image-samples'
import {
  curlTranscriptionSample,
  nodeRealtimeSample,
  nodeTranscriptionSample,
  pythonRealtimeSample,
  pythonTranscriptionSample,
} from '../speech-samples'
import { endpointLabel, endpointPath } from '../utils'

const sample = {
  baseUrl: 'https://gateway.example/v1',
  model: 'team "a"\'s model',
}

describe('speech samples', () => {
  it('offers each model where it can be called', () => {
    const model = (model_name: string, endpoints: string[]) =>
      ({
        model_name,
        endpoints,
        state: 'callable',
        provider: 'OpenAI',
        servable_types: ['speech2text'],
      }) as unknown as GatewayCatalogModel
    const both = model('gpt-transcribe', ['audio.transcriptions', 'realtime'])
    const live = model('gpt-live-transcribe', ['realtime'])
    expect(sampleModels([both, live], 'transcriptions')).toEqual([both])
    expect(sampleModels([both, live], 'realtime')).toEqual([both, live])
    expect(sampleModels([both, live], 'chat')).toEqual([])
  })

  it('keeps names with quotes valid in every language', () => {
    const quoted = JSON.stringify(sample.model)
    for (const code of [
      pythonTranscriptionSample(sample),
      nodeTranscriptionSample(sample),
      pythonRealtimeSample(sample),
      nodeRealtimeSample(sample),
    ])
      expect(code).toContain(quoted)
    expect(curlTranscriptionSample(sample)).toContain(
      `--form-string 'model=team "a"'\\''s model'`,
    )
  })

  it('connects a live session to the WebSocket address of the gateway', () => {
    expect(nodeRealtimeSample(sample)).toContain(
      '"wss://gateway.example/v1/realtime?intent=transcription"',
    )
    expect(
      nodeRealtimeSample({ ...sample, baseUrl: 'http://127.0.0.1:9390/v1' }),
    ).toContain('"ws://127.0.0.1:9390/v1/realtime?intent=transcription"')
  })
})

describe('speech calls in the log', () => {
  const log = {
    endpoint: 'realtime',
    stream: true,
    prompt_tokens: null,
    completion_tokens: null,
    total_tokens: null,
    usage_details: { audio_seconds: 8 },
  } as unknown as GatewayLog

  it('names the endpoint and says how much audio was charged', async () => {
    await setProductLanguage('en-US')
    expect(endpointPath('audio.transcriptions')).toBe(
      'POST /v1/audio/transcriptions',
    )
    expect(endpointLabel(i18n.t, log)).toBe('Live transcription · Streamed')
    expect(usageText(i18n.t, log)).toBe('8 s of audio')
  })

  it('shows tokens where the service counted those, and nothing it did not say', async () => {
    await setProductLanguage('en-US')
    expect(
      usageText(i18n.t, {
        ...log,
        prompt_tokens: 14,
        completion_tokens: 5,
        total_tokens: 19,
        usage_details: null,
      }),
    ).toBe('14 → 5')
    expect(usageText(i18n.t, { ...log, usage_details: null })).toBe('Unknown')
  })
})
