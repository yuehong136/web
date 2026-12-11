import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { createRuntimeTranscript } from '../../../features/runtime-workbench/runtime-transcript'
import { AgentRuntimeStatus } from '../../../features/runtime-workbench/types'
import { RuntimeChatMessageList } from '../runtime-chat-message-list'

const drawn = vi.hoisted(() => ({ texts: [] as string[] }))
vi.mock('@/components/chat/MarkdownCodeBlock', () => ({
  mergeMarkdownComponents: () => ({}),
  useMarkdownComponents: () => ({}),
  markdownConfig: {},
}))
vi.mock('@/components/chat/streaming-x-markdown', () => ({
  StreamingXMarkdown: ({ content }: { content: string }) => {
    drawn.texts.push(content)
    return <p>{content}</p>
  },
}))

let root: Root
let host: HTMLDivElement

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  drawn.texts = []
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

it('renders only the answer being written while it streams', async () => {
  const transcript = createRuntimeTranscript([
    { id: 'q1', role: 'user', content: 'First question' },
    { id: 'a1', role: 'assistant', content: 'First answer' },
    { id: 'q2', role: 'user', content: 'Second question' },
    { id: 'a2', role: 'assistant', content: '', isStreaming: true },
  ])
  await act(async () =>
    root.render(
      <RuntimeChatMessageList
        canvasId="canvas"
        rows={transcript.rows}
        status={AgentRuntimeStatus.RUNNING}
        onSubmitAwaitingInputs={() => {}}
      />,
    ),
  )
  const firstAnswer = host.querySelector('[data-message-id="assistant_a1"]')
  expect(firstAnswer?.textContent).toContain('First answer')
  drawn.texts = []

  await act(async () =>
    transcript.updateMessage('a2', (row) => ({ ...row, content: 'Second' })),
  )
  await act(async () =>
    transcript.updateMessage('a2', (row) => ({
      ...row,
      content: 'Second answer',
    })),
  )

  expect(drawn.texts).toEqual(['Second', 'Second answer'])
  expect(host.querySelector('[data-message-id="assistant_a1"]')).toBe(
    firstAnswer,
  )
  expect(
    host
      .querySelector('[data-message-id="assistant_a2"]')
      ?.getAttribute('data-run-phase'),
  ).toBe('running')
})

it('adds the input prompt as a row of its own under the finished answer', async () => {
  const transcript = createRuntimeTranscript([
    { id: 'q1', role: 'user', content: 'Question' },
    {
      id: 'a1',
      role: 'assistant',
      content: 'Finished',
      answerCompleted: true,
      separateInputPrompt: true,
      tips: 'Continue?',
    },
  ])
  await act(async () =>
    root.render(
      <RuntimeChatMessageList
        canvasId="canvas"
        rows={transcript.rows}
        status={AgentRuntimeStatus.WAITING_INPUT}
        onSubmitAwaitingInputs={() => {}}
      />,
    ),
  )
  const rows = [...host.querySelectorAll('[data-message-id]')]
  expect(rows).toHaveLength(3)
  expect(rows[1].textContent).toContain('Finished')
  expect(rows[1].textContent).not.toContain('Continue?')
  expect(rows[2].textContent).toContain('Continue?')
})

it('keeps the rows as they are when the caller renders with new handlers, and calls the latest', async () => {
  const transcript = createRuntimeTranscript([
    { id: 'q1', role: 'user', content: 'Question' },
    {
      id: 'a1',
      role: 'assistant',
      content: 'Answer',
      awaitingInputs: [
        { key: 'note', name: 'Note', type: 'line', optional: true, value: '' },
      ] as never,
    },
  ])
  const first = vi.fn()
  const second = vi.fn()
  const view = (submit: typeof first) => (
    <RuntimeChatMessageList
      canvasId="canvas"
      rows={transcript.rows}
      status={AgentRuntimeStatus.WAITING_INPUT}
      onSubmitAwaitingInputs={submit}
      onXCardAction={() => {}}
    />
  )
  await act(async () => root.render(view(first)))
  // The form a paused run shows is code of its own, fetched when first shown.
  await act(async () => {
    await vi.dynamicImportSettled()
  })
  drawn.texts = []

  await act(async () => root.render(view(second)))
  expect(drawn.texts).toEqual([])

  await act(async () =>
    host
      .querySelector<HTMLButtonElement>('form button[type="submit"]')!
      .click(),
  )
  expect(first).not.toHaveBeenCalled()
  expect(second).toHaveBeenCalledWith('a1', expect.any(Array))
})
