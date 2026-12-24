import { shell } from './samples'

/**
 * Speech to text and text to speech through the gateway. Every snippet reads
 * the key from GATEWAY_API_KEY, as the other media samples do, and was run
 * against OpenAI's models through the data plane.
 */
interface SpeechSample {
  baseUrl: string
  model: string
}

interface ReadAloudSample extends SpeechSample {
  provider: string
  /** The provider's own name of the model; `model` can be an alias. */
  upstream: string
  /** The text to read. */
  prompt: string
}

const json = JSON.stringify

export const pythonTranscriptionSample = ({ baseUrl, model }: SpeechSample) =>
  [
    'import os',
    'from pathlib import Path',
    'from openai import OpenAI',
    '',
    `client = OpenAI(base_url=${json(baseUrl)}, api_key=os.environ["GATEWAY_API_KEY"])`,
    'reply = client.audio.transcriptions.create(',
    `    model=${json(model)},`,
    '    file=Path("speech.wav"),',
    ')',
    'print(reply.text)',
  ].join('\n')

export const curlTranscriptionSample = ({ baseUrl, model }: SpeechSample) =>
  [
    `curl -fsS ${shell(`${baseUrl}/audio/transcriptions`)} \\`,
    '  -H "Authorization: Bearer ${GATEWAY_API_KEY:?}" \\',
    `  --form-string ${shell(`model=${model}`)} \\`,
    "  -F 'file=@speech.wav'",
  ].join('\n')

export const nodeTranscriptionSample = ({ baseUrl, model }: SpeechSample) =>
  [
    "import { createReadStream } from 'node:fs'",
    "import OpenAI from 'openai'",
    '',
    `const client = new OpenAI({ baseURL: ${json(baseUrl)}, apiKey: process.env.GATEWAY_API_KEY })`,
    'const reply = await client.audio.transcriptions.create({',
    `  model: ${json(model)},`,
    "  file: createReadStream('speech.wav'),",
    '})',
    'console.log(reply.text)',
  ].join('\n')

/** A live session: the recording stands in for a microphone and is sent as fast as it was spoken. */
export const pythonRealtimeSample = ({ baseUrl, model }: SpeechSample) =>
  [
    'import asyncio, base64, os, wave',
    'from openai import AsyncOpenAI',
    '',
    `client = AsyncOpenAI(base_url=${json(baseUrl)}, api_key=os.environ["GATEWAY_API_KEY"])`,
    '',
    'async def speak(live):',
    '    with wave.open("speech.wav") as audio:',
    '        while piece := audio.readframes(2400):',
    '            data = base64.b64encode(piece).decode()',
    '            await live.input_audio_buffer.append(audio=data)',
    '            await asyncio.sleep(0.1)',
    '    await live.input_audio_buffer.commit()',
    '',
    'async def main():',
    '    intent = {"intent": "transcription"}',
    '    async with client.realtime.connect(extra_query=intent) as live:',
    '        audio = {',
    '            "format": {"type": "audio/pcm", "rate": 24000},',
    `            "transcription": {"model": ${json(model)}},`,
    '            "turn_detection": None,',
    '        }',
    '        await live.session.update(',
    '            session={"type": "transcription", "audio": {"input": audio}}',
    '        )',
    '        speaking = asyncio.create_task(speak(live))',
    '        async for event in live:',
    '            if event.type == "error":',
    '                raise SystemExit(event.error.message)',
    '            if event.type.endswith("input_audio_transcription.delta"):',
    '                print(event.delta, end="", flush=True)',
    '            if event.type.endswith("input_audio_transcription.completed"):',
    '                break',
    '        await speaking',
    '',
    'asyncio.run(main())',
  ].join('\n')

/** The same with the WebSocket of Node.js 22 and of browsers, which takes the key as a subprotocol. */
export const nodeRealtimeSample = ({ baseUrl, model }: SpeechSample) =>
  [
    "import { readFile } from 'node:fs/promises'",
    "import { setTimeout as sleep } from 'node:timers/promises'",
    '',
    'const live = new WebSocket(',
    `  ${json(`${baseUrl.replace(/^http/, 'ws')}/realtime?intent=transcription`)},`,
    "  ['realtime', 'openai-insecure-api-key.' + process.env.GATEWAY_API_KEY],",
    ')',
    'const send = (event) => live.send(JSON.stringify(event))',
    'live.onopen = async () => {',
    '  const input = {',
    "    format: { type: 'audio/pcm', rate: 24000 },",
    `    transcription: { model: ${json(model)} },`,
    '    turn_detection: null,',
    '  }',
    "  send({ type: 'session.update', session: { type: 'transcription', audio: { input } } })",
    '  // A plain WAV file: its samples begin after a header of 44 bytes.',
    "  const speech = (await readFile('speech.wav')).subarray(44)",
    '  for (let at = 0; at < speech.length; at += 4800) {',
    "    const audio = speech.subarray(at, at + 4800).toString('base64')",
    "    send({ type: 'input_audio_buffer.append', audio })",
    '    await sleep(100)',
    '  }',
    "  send({ type: 'input_audio_buffer.commit' })",
    '}',
    'live.onmessage = ({ data }) => {',
    '  const event = JSON.parse(data)',
    "  if (event.type === 'error') console.error(event.error.message)",
    "  if (event.type.endsWith('input_audio_transcription.delta')) process.stdout.write(event.delta)",
    "  if (event.type.endsWith('input_audio_transcription.completed')) live.close()",
    '}',
  ].join('\n')

/**
 * A voice and a format the model has. Voices are each service's own: where
 * none is known the caller has to look one up. The format is always asked
 * for, since a service's default need not be the one the file is named after.
 */
function voiceAndFormat({ provider, upstream }: ReadAloudSample) {
  // Zhipu makes no mp3.
  if (provider === 'ZHIPU-AI') return { voice: 'tongtong', format: 'wav' }
  // The voice OpenAI recommends, which its tts-1 models do not have.
  if (provider === 'OpenAI' && !upstream.startsWith('tts-1'))
    return { voice: 'marin', format: 'mp3' }
  return { voice: 'alloy', format: 'mp3' }
}

export function pythonSpeechSample(sample: ReadAloudSample) {
  const { baseUrl, model, prompt } = sample
  const { voice, format } = voiceAndFormat(sample)
  return [
    'import os',
    'from openai import OpenAI',
    '',
    `client = OpenAI(base_url=${json(baseUrl)}, api_key=os.environ["GATEWAY_API_KEY"])`,
    '# The file is written while the text is still being read.',
    'with client.audio.speech.with_streaming_response.create(',
    `    model=${json(model)},`,
    `    voice=${json(voice)},`,
    `    input=${json(prompt)},`,
    `    response_format=${json(format)},`,
    ') as speech:',
    `    speech.stream_to_file("speech.${format}")`,
  ].join('\n')
}

export function curlSpeechSample(sample: ReadAloudSample) {
  const { baseUrl, model, prompt } = sample
  const { voice, format } = voiceAndFormat(sample)
  const body = json({ model, voice, input: prompt, response_format: format })
  return [
    // Keep UTF-8 text out of native curl's Windows argument conversion.
    `printf '%s' ${shell(body)} |`,
    `curl -fsS ${shell(`${baseUrl}/audio/speech`)} \\`,
    '  -H "Authorization: Bearer ${GATEWAY_API_KEY:?}" \\',
    "  -H 'Content-Type: application/json' \\",
    `  --data-binary @- -o speech.${format}`,
  ].join('\n')
}

export function nodeSpeechSample(sample: ReadAloudSample) {
  const { baseUrl, model, prompt } = sample
  const { voice, format } = voiceAndFormat(sample)
  return [
    "import { writeFile } from 'node:fs/promises'",
    "import OpenAI from 'openai'",
    '',
    `const client = new OpenAI({ baseURL: ${json(baseUrl)}, apiKey: process.env.GATEWAY_API_KEY })`,
    'const speech = await client.audio.speech.create({',
    `  model: ${json(model)},`,
    `  voice: ${json(voice)},`,
    `  input: ${json(prompt)},`,
    `  response_format: ${json(format)},`,
    '})',
    '// The file is written while the text is still being read.',
    `await writeFile('speech.${format}', speech.body)`,
  ].join('\n')
}
