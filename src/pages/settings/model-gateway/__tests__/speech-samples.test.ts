import { describe, expect, it } from 'vitest'
import type { GatewayCatalogModel, GatewayLog } from '@/api/model-gateway'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { logsToCsv } from '../components/logs/log-csv'
import { usageText } from '../components/logs/log-row'
import { sampleModels } from '../image-samples'
import {
  curlSpeechSample,
  curlTranscriptionSample,
  nodeRealtimeSample,
  nodeSpeechSample,
  nodeTranscriptionSample,
  pythonRealtimeSample,
  pythonSpeechSample,
  pythonTranscriptionSample,
} from '../speech-samples'
import { endpointLabel, endpointPath, spokeOtherwise } from '../utils'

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
    const voice = model('gpt-realtime-2.1-mini', ['audio.speech'])
    expect(sampleModels([both, live, voice], 'speech')).toEqual([voice])
    expect(sampleModels([voice], 'realtime')).toEqual([])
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

  it('asks for a voice the service has and keeps any text intact', () => {
    const asked = {
      ...sample,
      provider: 'OpenAI',
      upstream: 'gpt-realtime-2.1-mini',
      prompt: 'It\'s "half past nine".\nSee you!',
    }
    for (const code of [pythonSpeechSample(asked), nodeSpeechSample(asked)]) {
      expect(code).toContain(JSON.stringify(asked.prompt))
      expect(code).toContain('"marin"')
      expect(code).toContain(JSON.stringify(sample.model))
    }
    // The body of the curl form is what a shell makes of the quoted argument.
    const [printed] = curlSpeechSample(asked).split(' |\n')
    const argument = printed
      .slice("printf '%s' '".length, -1)
      .replaceAll(`'\\''`, "'")
    expect(JSON.parse(argument)).toEqual({
      model: sample.model,
      voice: 'marin',
      input: asked.prompt,
      response_format: 'mp3',
    })
  })

  it('asks each service for a voice and a format it has', () => {
    const asked = { ...sample, prompt: 'Hello' }
    const told = (provider: string, upstream: string) =>
      [pythonSpeechSample, curlSpeechSample, nodeSpeechSample].map((make) => {
        const code = make({ ...asked, provider, upstream })
        return [
          /voice"?[=:] ?"(\w+)"/.exec(code)?.[1],
          /response_format"?[=:] ?"(\w+)"/.exec(code)?.[1],
          /speech\.(mp3|wav)/.exec(code)?.[1],
        ].join(' ')
      })
    const everywhere = (answer: string) => [answer, answer, answer]
    expect(told('OpenAI', 'gpt-realtime-2.1-mini')).toEqual(
      everywhere('marin mp3 mp3'),
    )
    // The older models do not have that voice, and Zhipu makes no mp3.
    expect(told('OpenAI', 'tts-1-hd')).toEqual(everywhere('alloy mp3 mp3'))
    expect(told('ZHIPU-AI', 'glm-tts')).toEqual(everywhere('tongtong wav wav'))
    expect(told('VLLM', 'kokoro')).toEqual(everywhere('alloy mp3 mp3'))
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

  it('says how long a text was where its reading was counted in nothing else', async () => {
    await setProductLanguage('en-US')
    const read = {
      ...log,
      endpoint: 'audio.speech',
      stream: false,
      usage_details: { input_characters: 1204 },
    }
    expect(endpointPath('audio.speech')).toBe('POST /v1/audio/speech')
    expect(endpointLabel(i18n.t, read)).toBe('Text to speech')
    expect(usageText(i18n.t, read)).toBe('1,204 chars')
    const counted = {
      ...read,
      prompt_tokens: 113,
      completion_tokens: 115,
      total_tokens: 228,
      usage_details: { input_characters: 60, audio_seconds: 3.85 },
    }
    expect(usageText(i18n.t, counted)).toBe('113 → 115')
    expect(spokeOtherwise(counted)).toBe(false)
    expect(
      spokeOtherwise({
        usage_details: { ...counted.usage_details, verbatim: false },
      }),
    ).toBe(true)
    const [header, row] = logsToCsv(i18n.t, [counted]).split('\r\n')
    const at = header.split(',').indexOf('Characters to read')
    expect(row.split(',')[at]).toBe('60')
  })
})
