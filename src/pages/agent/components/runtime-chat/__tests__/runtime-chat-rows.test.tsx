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

it('keeps a manually collapsed step closed and never completes the next iteration on disconnection', async () => {
  const start = {
    event: 'node_started',
    data: {
      component_id: 'lookup',
      component_type: 'Tool',
      component_name: 'Find policies',
      inputs: { days: 0 },
    },
  }
  const transcript = createRuntimeTranscript([
    {
      id: 'a',
      role: 'assistant',
      content: 'Partial answer',
      logEvents: [start],
      isStreaming: true,
    },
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
  const summary = host.querySelector<HTMLElement>('.run-trace > summary')!
  await act(async () => summary.click())
  const first = host.querySelector<HTMLButtonElement>(
    '.runtime-timeline button',
  )!
  expect(first.getAttribute('aria-expanded')).toBe('true')
  await act(async () => first.click())
  await act(async () =>
    transcript.updateMessage('a', (row) => ({
      ...row,
      isStreaming: false,
      interrupted: true,
      error: 'stale translation',
      logEvents: [
        start,
        {
          event: 'node_finished',
          data: { component_id: 'lookup', outputs: { found: false } },
        },
        start,
      ],
    })),
  )
  expect(first.getAttribute('aria-expanded')).toBe('false')
  expect(first.hasAttribute('aria-controls')).toBe(false)
  expect(summary.textContent).toContain('2 steps')
  expect(summary.textContent).toContain('Unconfirmed')
  expect(summary.textContent).not.toContain('Completed')
  expect(host.textContent).not.toContain('stale translation')
  expect(host.textContent).toContain('before completion was confirmed')
  expect(
    [...host.querySelectorAll<HTMLElement>('.runtime-timeline-item')].map(
      (step) => step.dataset.status,
    ),
  ).toEqual(['success', 'abort'])
})

it('shows a failure once without treating its text as an answer or a stopped task', async () => {
  const transcript = createRuntimeTranscript([
    {
      id: 'err',
      role: 'assistant',
      content: 'No matching tool',
      error: 'No matching tool',
      logEvents: [{ event: 'error', data: {} }],
    },
  ])
  await act(async () =>
    root.render(
      <RuntimeChatMessageList
        canvasId="canvas"
        rows={transcript.rows}
        status={AgentRuntimeStatus.ERROR}
        onSubmitAwaitingInputs={() => {}}
      />,
    ),
  )
  expect(drawn.texts).toEqual([])
  expect(host.textContent?.match(/No matching tool/g)).toHaveLength(1)
  expect(host.querySelector('.run-trace > summary')?.textContent).toContain(
    '1 failed',
  )
  expect(host.textContent).not.toContain('Stopped')
})
