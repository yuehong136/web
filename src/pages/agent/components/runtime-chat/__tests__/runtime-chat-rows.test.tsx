import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { createRuntimeTranscript } from '../../../features/runtime-workbench/runtime-transcript'
import { AgentRuntimeStatus } from '../../../features/runtime-workbench/types'
import { SharedTrace } from '../runtime-chat-row'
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

it('offers to read an answer aloud, but not to a visitor of a shared page', async () => {
  const transcript = createRuntimeTranscript([
    { id: 'a1', role: 'assistant', content: 'Answer', isStreaming: false },
  ])
  const list = (
    <RuntimeChatMessageList
      canvasId="canvas"
      rows={transcript.rows}
      status={AgentRuntimeStatus.SUCCESS}
      onSubmitAwaitingInputs={() => {}}
    />
  )
  const button = () => host.querySelector('button[aria-label="Read aloud"]')
  await act(async () => root.render(list))
  expect(button()).not.toBeNull()
  await act(async () =>
    root.render(<SharedTrace value={{} as never}>{list}</SharedTrace>),
  )
  expect(host.textContent).toContain('Answer')
  expect(button()).toBeNull()
})

it('describes a finished empty turn without marking it as an error', async () => {
  const transcript = createRuntimeTranscript([
    { id: 'a1', role: 'assistant', content: '', isStreaming: false },
  ])
  await act(async () =>
    root.render(
      <RuntimeChatMessageList
        canvasId="canvas"
        rows={transcript.rows}
        status={AgentRuntimeStatus.SUCCESS}
        onSubmitAwaitingInputs={() => {}}
      />,
    ),
  )
  expect(host.querySelector('output')?.textContent).toBe('Empty response')
  expect(host.querySelector('[data-run-error]')).toBeNull()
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

it('describes the trace on focus without exposing node inputs or adding a second button', async () => {
  const transcript = createRuntimeTranscript([
    {
      id: 'a',
      role: 'assistant',
      content: 'Partial answer',
      isStreaming: true,
      logEvents: [
        {
          event: 'node_started',
          data: {
            component_id: 'lookup',
            component_name: 'Find policies',
            component_type: 'Tool',
            inputs: { term: 'private query' },
          },
        },
      ],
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
  const trigger = host.querySelector<HTMLButtonElement>('.run-trace > button')!
  expect(trigger.querySelector('button')).toBeNull()
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  await act(async () => trigger.focus())
  const hint = document.getElementById(
    trigger.getAttribute('aria-describedby')!,
  )
  expect(hint?.textContent).toBe('Node timeline')
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  await act(async () => trigger.click())
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  await act(async () => trigger.click())
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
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
  const summary = host.querySelector<HTMLElement>('.run-trace > button')!
  expect(summary.textContent).toContain('Find policies')
  expect(summary.textContent).not.toContain('days')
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
  expect(host.querySelector('.run-trace > button')?.textContent).toContain(
    '1 failed',
  )
  expect(host.textContent).not.toContain('Stopped')
})

it('says that a stopped run keeps no part of its answer', async () => {
  const transcript = createRuntimeTranscript([
    { id: 'q', role: 'user', content: 'Question' },
    { id: 'a', role: 'assistant', content: 'Half an', locallyStopped: true },
  ])
  await act(async () =>
    root.render(
      <RuntimeChatMessageList
        canvasId="canvas"
        rows={transcript.rows}
        status={AgentRuntimeStatus.STOPPED}
        onSubmitAwaitingInputs={() => {}}
      />,
    ),
  )
  const notice = () =>
    host.querySelector('[data-message-id="assistant_a"] output')?.textContent
  expect(host.textContent).toContain('Half an')
  expect(notice()).toBe(
    'Stopped receiving. The server may still be running.Unfinished replies aren’t saved. Copy what you need, or ask again.',
  )
  // Nothing arrived, so there is nothing to copy.
  await act(async () =>
    transcript.updateMessage('a', (row) => ({ ...row, content: '' })),
  )
  expect(notice()).toBe('Stopped receiving. The server may still be running.')
})

it('identifies a failed operation and only marks an exact, expanded duplicate of the run error', async () => {
  const start = {
    component_id: 'node-id',
    component_type: 'Tool',
    component_name: 'Check calendar',
  }
  const transcript = createRuntimeTranscript([
    {
      id: 'failed-step',
      role: 'assistant',
      content: '',
      error: 'Calendar unavailable',
      logEvents: [
        { event: 'node_started', data: { ...start, inputs: { day: 0 } } },
        {
          event: 'node_finished',
          data: {
            ...start,
            error: 'Calendar unavailable',
            outputs: { available: false },
          },
        },
      ],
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
  const summary = host.querySelector<HTMLButtonElement>('.run-trace > button')!
  expect(summary.textContent).toContain('Check calendar')
  expect(summary.textContent).toContain('1 failed')
  expect(summary.textContent).not.toMatch(/day|Calendar unavailable/)
  await act(async () => summary.click())
  expect(host.querySelector('[data-run-error]')?.textContent).toBe(
    'Calendar unavailable',
  )
  const details = host.querySelector('[data-repeats-run-error]')!
  expect(
    [...details.querySelectorAll('pre')].map((el) => el.textContent),
  ).toEqual([
    'Calendar unavailable',
    '{\n  "day": 0\n}',
    '{\n  "available": false\n}',
  ])
  const step = host.querySelector<HTMLButtonElement>(
    '.runtime-timeline-item button',
  )!
  await act(async () => step.click())
  expect(host.querySelector('[data-repeats-run-error]')).toBeNull()
  await act(async () => step.click())
  await act(async () =>
    transcript.updateMessage('failed-step', (message) => ({
      ...message,
      error: 'Run stopped unexpectedly',
    })),
  )
  expect(host.querySelector('[data-repeats-run-error]')).toBeNull()
  expect(host.textContent).toContain('Calendar unavailable')
  expect(host.querySelector('[data-run-error]')?.textContent).toBe(
    'Run stopped unexpectedly',
  )
})

it('uses the observed operation instead of a second thinking placeholder before the first token', async () => {
  const transcript = createRuntimeTranscript([
    {
      id: 'streaming',
      role: 'assistant',
      content: '',
      isStreaming: true,
      logEvents: [
        {
          event: 'node_started',
          data: {
            component_id: 'search',
            component_name: 'Find handbook',
            inputs: { query: 'request' },
          },
        },
      ],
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
  const trace = host.querySelector('.run-trace > button')
  expect(trace?.textContent).toContain('Find handbook')
  expect(host.querySelector('output[aria-label]')).toBeNull()
  await act(async () =>
    transcript.updateMessage('streaming', (message) => ({
      ...message,
      content: 'First line',
    })),
  )
  expect(host.textContent).toContain('First line')
  expect(host.querySelector('.run-trace > button')).toBe(trace)
})

it('only private assistant replies offer generated document previews', async () => {
  const generated = {
    doc_id: 'doc1',
    name: 'result.md',
    preview_url: 'https://untrusted.invalid/report',
  }
  const transcript = createRuntimeTranscript([
    { id: 'q', role: 'user', content: 'question', files: [generated] },
    {
      id: 'a',
      role: 'assistant',
      content: 'answer',
      files: [
        generated,
        { doc_id: '..', name: 'unsafe.md' },
        { id: 'file', name: 'source.pdf' },
        { doc_id: 'doc2', name: 'unknown.exe' },
      ],
    },
  ])
  const render = (privateAttachments?: boolean) =>
    act(async () =>
      root.render(
        <RuntimeChatMessageList
          canvasId="canvas"
          rows={transcript.rows}
          status={AgentRuntimeStatus.SUCCESS}
          onSubmitAwaitingInputs={() => {}}
          onDownloadAttachment={() => {}}
          privateAttachments={privateAttachments}
        />,
      ),
    )
  const previews = () =>
    host.querySelectorAll('button[aria-label^="Document preview"]')
  await render()
  expect(previews()).toHaveLength(0)
  await render(true)
  expect(previews()).toHaveLength(1)
  expect(previews()[0].getAttribute('aria-label')).toContain('result.md')
  expect(host.innerHTML).not.toContain('untrusted.invalid')
})

it.each([
  ['the answers', 'Blue'],
  ['the note that there are none', ''],
])('moves the focus from the sent form to %s', async (_, value) => {
  const transcript = createRuntimeTranscript([
    {
      id: 'a1',
      role: 'assistant',
      content: 'One more thing',
      awaitingInputs: [
        { key: 'colour', name: 'Colour', type: 'line', optional: true, value },
      ] as never,
    },
  ])
  const send = (id: string, answers: never) =>
    transcript.setMessages((messages) => [
      ...messages.map((message) =>
        message.id === id ? { ...message, awaitingInputs: undefined } : message,
      ),
      { id: 'q2', role: 'user', content: '', answers },
      { id: 'a2', role: 'assistant', content: '', isStreaming: true },
    ])
  const list = (
    <RuntimeChatMessageList
      canvasId="canvas"
      rows={transcript.rows}
      status={AgentRuntimeStatus.WAITING_INPUT}
      onSubmitAwaitingInputs={(id, answers) => send(id, answers as never)}
    />
  )
  await act(async () => root.render(list))
  await act(async () => {
    await vi.dynamicImportSettled()
  })
  const button = host.querySelector<HTMLButtonElement>('[type="submit"]')!
  button.focus()
  await act(async () => button.click())
  const summary = host.querySelector<HTMLElement>('[data-submitted-answers]')!
  expect(document.activeElement).toBe(summary)
  expect(summary.textContent).toBe(
    value ? 'ColourBlue' : 'Sent without answers',
  )
  // The log around it announces what is added to it; the focus is enough.
  expect(summary.getAttribute('aria-live')).toBe('off')

  // Only at that moment, not when the conversation is drawn again.
  summary.blur()
  await act(async () => root.render(null))
  await act(async () => root.render(list))
  expect(document.activeElement).toBe(document.body)
})
