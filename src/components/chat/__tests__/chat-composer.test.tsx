import { act } from 'react'
import { conversationAPI } from '@/api/conversation'
import { apiClient } from '@/api/client'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  ChatComposer,
  type ChatComposerProps,
  type ComposerState,
} from '../chat-composer'
import { stubChatDOM } from './chat-dom'
import { setProductLanguage } from '@/locales/i18n'

let root: Root
let host: HTMLDivElement
const send = vi.fn()
const stop = vi.fn()
const change = vi.fn()
const render = (
  state: ComposerState = { kind: 'ready' },
  value = 'draft',
  options: Pick<
    ChatComposerProps,
    'disabled' | 'allowEmpty' | 'slots' | 'transcriptionScope'
  > = {},
) =>
  act(async () =>
    root.render(
      <ChatComposer
        value={value}
        onChange={change}
        onSubmit={send}
        state={state}
        placeholder="Message"
        {...options}
      />,
    ),
  )
const key = (options: KeyboardEventInit = {}) =>
  act(async () => {
    host.querySelector('textarea')!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        ...options,
      }),
    )
  })
beforeEach(async () => {
  stubChatDOM()
  await setProductLanguage('en-US')
  send.mockReset()
  stop.mockReset()
  change.mockReset()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('submits a normal Enter exactly once and leaves modified Enter to the editor', async () => {
  await render()
  for (const options of [
    { shiftKey: true },
    { ctrlKey: true },
    { altKey: true },
    { metaKey: true },
    { repeat: true },
  ])
    await key(options)
  expect(send).not.toHaveBeenCalled()
  await key()
  expect(send).toHaveBeenCalledExactlyOnceWith('draft')
})

it('focuses the draft from the empty toolbar while leaving tool clicks alone', async () => {
  const select = vi.fn()
  await render({ kind: 'ready' }, 'draft', {
    slots: {
      leading: (
        <button type="button" onClick={select}>
          Tool
        </button>
      ),
    },
  })
  const footer = host.querySelector<HTMLElement>(
    '[data-slot="input-group-addon"][data-align="block-end"]',
  )!
  const tool = footer.querySelector('button')!
  tool.focus()
  await act(async () => tool.click())
  expect(select).toHaveBeenCalledOnce()
  expect(document.activeElement).toBe(tool)
  await act(async () => footer.click())
  expect(document.activeElement).toBe(host.querySelector('textarea'))
  expect(send).not.toHaveBeenCalled()
})

it('IME candidate confirmation, keyCode 229 and Process never submit or clear a draft', async () => {
  await render()
  const input = host.querySelector('textarea')!
  await act(async () =>
    input.dispatchEvent(
      new CompositionEvent('compositionstart', { bubbles: true }),
    ),
  )
  await key()
  await act(async () =>
    host
      .querySelector<HTMLButtonElement>('button[aria-label="Submit"]')!
      .click(),
  )
  expect(send).not.toHaveBeenCalled()
  await act(async () =>
    input.dispatchEvent(
      new CompositionEvent('compositionend', { bubbles: true }),
    ),
  )
  await key({ isComposing: true })
  await key({ keyCode: 229 })
  await key({ key: 'Process' })
  expect(send).not.toHaveBeenCalled()
  expect(input.value).toBe('draft')
  await key()
  expect(send).toHaveBeenCalledTimes(1)
})

it('a prepared or empty request cannot submit; running keeps the next draft editable and offers local stop', async () => {
  await render({ kind: 'blocked' })
  await key()
  expect(host.querySelector('textarea')!.disabled).toBe(false)
  expect(
    host.querySelector<HTMLButtonElement>('button[aria-label="Submit"]')!
      .disabled,
  ).toBe(true)
  await render({ kind: 'ready' }, '   ')
  await key()
  expect(send).not.toHaveBeenCalled()
  await render({ kind: 'running', stop }, 'next draft')
  await key()
  expect(host.querySelector('textarea')!.value).toBe('next draft')
  expect(host.querySelector('textarea')!.disabled).toBe(false)
  expect(host.querySelector('button[aria-label="Submit"]')).toBeNull()
  await act(async () =>
    host
      .querySelector<HTMLButtonElement>('button[aria-label="Stop receiving"]')!
      .click(),
  )
  expect(stop).toHaveBeenCalledOnce()
  expect(send).not.toHaveBeenCalled()
})

it('language changes retain the editor, focus and the user draft', async () => {
  await render({ kind: 'ready' }, '用户未提交的草稿')
  const input = host.querySelector('textarea')!
  input.focus()
  input.setSelectionRange(2, 4)
  await act(async () => {
    await setProductLanguage('zh-CN')
  })
  expect(host.querySelector('textarea')).toBe(input)
  expect(document.activeElement).toBe(input)
  expect(input.value).toBe('用户未提交的草稿')
  expect(input.selectionStart).toBe(2)
  expect(input.selectionEnd).toBe(4)
  expect(send).not.toHaveBeenCalled()
})

it('allows attachment or task-only submission while preserving disabled and run gates', async () => {
  await render({ kind: 'ready' }, '', { allowEmpty: true })
  await key()
  expect(send).toHaveBeenCalledExactlyOnceWith('')
  send.mockClear()

  await render({ kind: 'ready' }, 'waiting for inputs', {
    allowEmpty: true,
    disabled: true,
  })
  expect(host.querySelector('textarea')!.disabled).toBe(true)
  expect(
    host.querySelector<HTMLButtonElement>('button[aria-label="Submit"]')!
      .disabled,
  ).toBe(true)
  await key()
  await render({ kind: 'blocked' }, '', { allowEmpty: true })
  await key()
  await render({ kind: 'running', stop }, '', { allowEmpty: true })
  await key()
  expect(send).not.toHaveBeenCalled()
  expect(host.querySelector('textarea')!.disabled).toBe(false)
})

function microphone(type = 'audio/webm;codecs=opus') {
  const stopTrack = vi.fn()
  const stream = { getTracks: () => [{ stop: stopTrack }] }
  const getUserMedia = vi.fn(async () => stream)
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
  class Recorder {
    static isTypeSupported = (candidate: string) => candidate === type
    state = 'inactive'
    onstop?: () => void
    ondataavailable?: (event: { data: Blob }) => void
    start() {
      this.state = 'recording'
    }
    stop() {
      this.state = 'inactive'
      this.ondataavailable?.({ data: new Blob(['voice'], { type }) })
      this.onstop?.()
    }
  }
  vi.stubGlobal('MediaRecorder', Recorder)
  const transcribe = vi.spyOn(conversationAPI, 'transcribeAudio')
  return { stopTrack, transcribe, getUserMedia, stream }
}

const startVoice = 'Start voice input'
const endVoice = 'Stop and transcribe'
const scope = { transcriptionScope: 'account/thread-1' }
const voiceButton = (name: string) =>
  host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!
const clickVoice = (name: string) => act(async () => voiceButton(name).click())

it.each([undefined, null, true, 'present'])(
  'keeps text usable when getUserMedia is not callable (%s)',
  async (getUserMedia) => {
    const { transcribe } = microphone()
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
    await render({ kind: 'ready' }, 'typed message', scope)
    expect(voiceButton(startVoice)).toBeNull()
    expect(send).not.toHaveBeenCalled()
    await key()
    expect(send).toHaveBeenCalledExactlyOnceWith('typed message')
    expect(transcribe).not.toHaveBeenCalled()
  },
)

it.each([
  ['audio/webm;codecs=opus', 'webm'],
  ['audio/mp4', 'm4a'],
  ['audio/ogg;codecs=opus', 'ogg'],
])(
  'adds %s speech to the current draft without sending',
  async (type, extension) => {
    const { stopTrack, transcribe, getUserMedia } = microphone(type)
    transcribe.mockResolvedValue('transcript')
    await render()
    expect(voiceButton(startVoice)).toBeNull()
    await render({ kind: 'ready' }, 'draft', scope)
    expect(voiceButton(startVoice).type).toBe('button')
    await clickVoice(startVoice)
    expect(voiceButton(endVoice).type).toBe('button')
    expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({ audio: true })
    await key()
    await render({ kind: 'ready' }, 'edited', scope)
    await clickVoice(endVoice)
    expect(stopTrack).toHaveBeenCalledOnce()
    expect(transcribe).toHaveBeenCalledOnce()
    const [file] = transcribe.mock.calls[0]
    expect(file.name).toBe('voice.' + extension)
    expect(file.type).toBe(type)
    expect(file.size).toBe(5)
    expect(change).toHaveBeenCalledExactlyOnceWith('edited transcript')
    expect(send).not.toHaveBeenCalled()
  },
)

it('cancels active recording on Escape and discards late permission grants', async () => {
  const { getUserMedia, stream, stopTrack, transcribe } = microphone()
  const granting = Promise.withResolvers<typeof stream>()
  getUserMedia.mockReturnValueOnce(granting.promise)
  await render({ kind: 'ready' }, 'draft', scope)
  await clickVoice(startVoice)
  expect(voiceButton('Cancel voice input').type).toBe('button')
  await clickVoice('Cancel voice input')
  expect(send).not.toHaveBeenCalled()
  await act(async () => granting.resolve(stream))
  expect(stopTrack).toHaveBeenCalledOnce()
  await clickVoice(startVoice)
  await key({ key: 'Escape' })
  expect(stopTrack).toHaveBeenCalledTimes(2)
  expect(transcribe).not.toHaveBeenCalled()
  expect(change).not.toHaveBeenCalled()
})

it('aborts pending transcription before switching conversations', async () => {
  const { transcribe } = microphone()
  const pending = Promise.withResolvers<string>()
  transcribe.mockReturnValue(pending.promise)
  await render({ kind: 'ready' }, 'draft', scope)
  await clickVoice(startVoice)
  await clickVoice(endVoice)
  expect(host.textContent).toContain('Transcribing')
  await key()
  await render({ kind: 'ready' }, 'unrelated', {
    transcriptionScope: 'account/thread-2',
  })
  expect(transcribe.mock.calls[0][1]?.signal?.aborted).toBe(true)
  await act(async () => pending.resolve('previous draft'))
  expect(change).not.toHaveBeenCalled()
  expect(send).not.toHaveBeenCalled()
})

it('discards a microphone recording on account change before upload', async () => {
  const { stopTrack, transcribe } = microphone()
  const owner = vi.fn(() => true)
  vi.spyOn(apiClient, 'captureOwner').mockReturnValue(owner)
  await render({ kind: 'ready' }, 'draft', scope)
  await clickVoice(startVoice)
  owner.mockReturnValue(false)
  await clickVoice(endVoice)
  expect(transcribe).not.toHaveBeenCalled()
  expect(stopTrack).toHaveBeenCalledOnce()
})

it('keeps text intact when microphone permission or transcription fails', async () => {
  const { getUserMedia, transcribe, stopTrack } = microphone()
  getUserMedia.mockRejectedValueOnce(new Error('sensitive microphone detail'))
  transcribe.mockRejectedValueOnce(new Error('sensitive provider detail'))
  await render({ kind: 'ready' }, 'draft', scope)
  await clickVoice(startVoice)
  expect(host.querySelector('[role=alert]')?.textContent).toContain(
    'microphone',
  )
  await clickVoice(startVoice)
  await clickVoice(endVoice)
  expect(host.querySelector('[role=alert]')?.textContent).toContain(
    'Could not transcribe',
  )
  expect(host.textContent).not.toContain('sensitive')
  expect(stopTrack).toHaveBeenCalledOnce()
  expect(change).not.toHaveBeenCalled()
  await key()
  expect(send).toHaveBeenCalledExactlyOnceWith('draft')
})
