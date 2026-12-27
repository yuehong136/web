import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createTranscriptStore } from '@/lib/chat/transcript-store'
import { setProductLanguage } from '@/locales/i18n'
import type { ChatMessage } from '../../types'
import { ChatSection } from '../ChatSection'
import { HomeFrame } from './home-frame'

vi.mock('@/components/chat/CodeBlock', () => ({ CodeBlock: () => null }))
vi.mock('@/components/chat/MarkdownCodeBlock', () => ({
  markdownConfig: {},
  getMarkdownStreamingOptions: () => ({}),
  mergeMarkdownComponents: (components?: object) => components ?? {},
  useMarkdownComponents: (components?: object) => components ?? {},
}))
vi.mock('@/hooks/use-llm-request', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-llm-request')>()),
  useFetchMyLLMs: () => ({ myLLMs: null, isLoading: false }),
}))
vi.mock('../chat-image-answer', () => ({ ChatImageAnswer: () => null }))
vi.mock('../home-composer', () => ({ HomeComposer: () => null }))
vi.mock('@/components/patterns/chat/chat-scroll-viewport', () => ({
  ChatScrollViewport: ({ children }: { children: ReactNode }) => (
    <div role="log">{children}</div>
  ),
}))

let root: Root
let container: HTMLDivElement
const onRetry = vi.fn<(answer: string, edited?: string) => boolean>()

const message = (
  id: string,
  role: ChatMessage['role'],
  extra: Partial<ChatMessage> = {},
): ChatMessage => ({ id, role, content: id, timestamp: '', ...extra })
const thread = (
  question: Partial<ChatMessage> = {},
  answer: Partial<ChatMessage> = {},
) => [
  message('q1', 'user'),
  message('a1', 'assistant'),
  message('q2', 'user', question),
  message('a2', 'assistant', { completionConfirmed: true, ...answer }),
]
const render = (messages: ChatMessage[], isStreaming = false) =>
  act(async () => {
    root.render(
      <HomeFrame>
        <ChatSection
          transcript={createTranscriptStore(messages)}
          inputValue=""
          onInputChange={() => undefined}
          onSend={() => undefined}
          onStop={() => undefined}
          isStreaming={isStreaming}
          onRetry={onRetry}
        />
      </HomeFrame>,
    )
    await vi.dynamicImportSettled()
  })
const buttons = (label: string) => [
  ...container.querySelectorAll<HTMLButtonElement>(
    `button[aria-label="${label}"]`,
  ),
]
const editor = () =>
  container.querySelector<HTMLTextAreaElement>(
    'textarea[aria-label="Edit your question and ask again"]',
  )
const click = (button: HTMLElement) => act(async () => button.click())
const press = (name: string, options: KeyboardEventInit = {}) =>
  act(async () => {
    editor()!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
        ...options,
      }),
    )
  })
const write = (text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(editor(), text)
    editor()!.dispatchEvent(new Event('input', { bubbles: true }))
  })

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  await setProductLanguage('en-US')
  onRetry.mockReset().mockReturnValue(true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

it('offers both on the newest question and answer only', async () => {
  await render(thread())
  expect(buttons('Regenerate')).toHaveLength(1)
  expect(buttons('Edit question')).toHaveLength(1)
  await click(buttons('Regenerate')[0])
  expect(onRetry).toHaveBeenCalledExactlyOnceWith('a2', undefined)
})

it.each([
  ['while an answer is written', thread(), true],
  ['for a question with chosen skills', thread({ methods: [{} as never] })],
  ['for an image', thread({}, { generatedImages: ['image'] })],
])('offers neither %s', async (_, messages, isStreaming = false) => {
  await render(messages, isStreaming)
  expect(buttons('Regenerate')).toHaveLength(0)
  expect(buttons('Edit question')).toHaveLength(0)
})

it('leaves asking again to the notice when the answer failed', async () => {
  await render(thread({}, { status: { kind: 'network', partial: false } }))
  expect(buttons('Regenerate')).toHaveLength(0)
  expect(buttons('Edit question')).toHaveLength(1)
})

it('edits the question in place and sends it with Enter', async () => {
  await render(thread())
  await click(buttons('Edit question')[0])
  expect(document.activeElement).toBe(editor())
  expect(editor()!.value).toBe('q2')
  expect(editor()!.selectionStart).toBe(2)

  await write('  ')
  await press('Enter')
  expect(onRetry).not.toHaveBeenCalled()
  await write('q2, edited')
  await press('Enter', { isComposing: true })
  await press('Enter', { shiftKey: true })
  expect(onRetry).not.toHaveBeenCalled()
  await press('Enter')
  expect(onRetry).toHaveBeenCalledExactlyOnceWith('a2', 'q2, edited')
})

it('keeps the text while the question cannot be sent', async () => {
  onRetry.mockReturnValue(false)
  await render(thread())
  await click(buttons('Edit question')[0])
  await write('q2, edited')
  await press('Enter')
  expect(editor()?.value).toBe('q2, edited')
})

it('puts the question and the focus back on Escape, but not from an input method', async () => {
  await render(thread())
  await click(buttons('Edit question')[0])
  await write('something else')
  await press('Escape', { isComposing: true })
  expect(editor()).not.toBeNull()
  await press('Escape')
  expect(editor()).toBeNull()
  expect(container.textContent).toContain('q2')
  expect(container.textContent).not.toContain('something else')
  expect(document.activeElement).toBe(buttons('Edit question')[0])
})
