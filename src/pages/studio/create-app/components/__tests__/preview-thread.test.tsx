import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { createTranscriptStore } from '@/lib/chat/transcript-store'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import { setProductLanguage } from '@/locales/i18n'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import type { PreviewMessage } from '../../types'
import { PreviewThread, type PreviewThreadProps } from '../preview-thread'

/** Every answer body that rendered, by its text. */
const drawn = vi.hoisted(() => [] as string[])
vi.mock('@/lib/clipboard', () => ({ copyToClipboardWithFeedback: vi.fn() }))
vi.mock('../preview-answer', () => ({
  PreviewAnswer: ({
    content,
    runPhase,
    isStreaming,
    references = [],
    onViewReference,
  }: {
    content: string
    runPhase?: string
    isStreaming: boolean
    references?: ReferenceChunk[]
    onViewReference: (
      chunk: ReferenceChunk,
      references: ReferenceChunk[],
    ) => void
  }) => {
    drawn.push(content)
    return (
      <p data-answer-phase={runPhase} data-answer-streaming={isStreaming}>
        {content}
        {references.length > 0 && (
          <button
            type="button"
            onClick={() => onViewReference(references[0], references)}
          >
            Open source
          </button>
        )}
      </p>
    )
  },
}))

let root: Root
let host: HTMLDivElement
beforeEach(async () => {
  stubChatDOM()
  drawn.length = 0
  await setProductLanguage('en-US')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

const source: ReferenceChunk = { id: 'chunk-1', content: 'Source text' }
const conversation: PreviewMessage[] = [
  { id: 'prologue-1', role: 'assistant', content: 'Opening' },
  { id: 'user-1', role: 'user', content: 'First question' },
  { id: 'preview-1', role: 'assistant', content: 'First answer' },
  { id: 'user-2', role: 'user', content: 'Second question' },
  {
    id: 'preview-2',
    role: 'assistant',
    content: 'Second answer',
    references: [source],
  },
]
const streaming: PreviewMessage[] = [
  ...conversation.slice(0, 4),
  { id: 'preview-2', role: 'assistant', content: 'Part', runPhase: 'running' },
]

const thread = (
  transcript: PreviewThreadProps['transcript'],
  props: Partial<Omit<PreviewThreadProps, 'transcript'>> = {},
) => (
  <PreviewThread
    transcript={transcript}
    canRegenerate
    onRegenerate={() => {}}
    onViewReference={() => {}}
    {...props}
  />
)
const grow = (content: string) => (previous: PreviewMessage[]) =>
  previous.map((message) =>
    message.id === 'preview-2' ? { ...message, content } : message,
  )
const rows = () => [...host.querySelectorAll<HTMLElement>('[data-message-id]')]
const answers = () =>
  rows().filter((row) => row.dataset.messageRole === 'assistant')
const phases = () =>
  [...host.querySelectorAll('[data-answer-phase]')].map((answer) =>
    answer.getAttribute('data-answer-phase'),
  )

it('keeps the rows, turns and actions as the shared list draws them', async () => {
  const regenerate = vi.fn()
  await act(async () =>
    root.render(
      thread(createTranscriptStore(conversation), { onRegenerate: regenerate }),
    ),
  )
  const list = host.querySelector('ol.chat-transcript')!
  expect(list.getAttribute('data-offscreen')).toBe('skip')
  expect(rows().map((row) => row.dataset.messageId)).toEqual([
    'prologue-1',
    'user-1',
    'preview-1',
    'user-2',
    'preview-2',
  ])
  expect(
    [...host.querySelectorAll('[data-turn-id]')].map(
      (turn) => turn.querySelector('.chat-message-body')?.textContent,
    ),
  ).toEqual(['First question', 'Second question'])
  // The app and the user are shown beside every message.
  expect(host.querySelectorAll('.chat-message-avatar')).toHaveLength(5)
  expect(host.querySelectorAll('[data-answer-identity]')).toHaveLength(3)
  // The opening message has no actions; only the newest answer keeps its
  // actions visible and can be regenerated; questions have none.
  expect(
    answers().map((answer) => {
      const actions = answer.querySelector('.chat-message-actions')
      return actions ? actions.hasAttribute('data-persistent') : null
    }),
  ).toEqual([null, false, true])
  expect(
    host.querySelectorAll('[data-turn-id] .chat-message-actions'),
  ).toHaveLength(0)
  const buttons = host.querySelectorAll<HTMLButtonElement>(
    '[aria-label="Regenerate"]',
  )
  expect(buttons).toHaveLength(1)
  expect(answers()[2].contains(buttons[0])).toBe(true)
  await act(async () => buttons[0].click())
  expect(regenerate).toHaveBeenCalledOnce()
  await act(async () =>
    answers()[1]
      .querySelector<HTMLButtonElement>('[aria-label="Copy"]')!
      .click(),
  )
  expect(copyToClipboardWithFeedback).toHaveBeenCalledExactlyOnceWith(
    'First answer',
    expect.any(String),
    expect.any(String),
  )
})

it('shows the thinking line until the first text, and no actions while the answer streams', async () => {
  const transcript = createTranscriptStore<PreviewMessage>([
    ...conversation.slice(0, 4),
    { id: 'preview-2', role: 'assistant', content: '', runPhase: 'running' },
  ])
  await act(async () => root.render(thread(transcript)))
  const active = () => answers()[2]
  expect(active().getAttribute('data-run-phase')).toBe('running')
  expect(active().querySelector('output')).not.toBeNull()
  expect(drawn).toEqual(['Opening', 'First answer'])
  await act(async () => transcript.setMessages(grow('Part')))
  expect(active().querySelector('output')).toBeNull()
  expect(
    active().querySelector('[data-answer-streaming="true"]'),
  ).not.toBeNull()
  expect(active().querySelector('.chat-message-actions')).toBeNull()
  expect(answers()[1].querySelector('.chat-message-actions')).not.toBeNull()
  expect(phases()).toEqual(['completed', 'completed', 'running'])
  // Only the answer being written says so on its row.
  expect(
    rows().filter((row) => row.hasAttribute('data-run-phase')),
  ).toHaveLength(1)
})

it('gives the outcome of the run to the newest answer and renders only that one', async () => {
  const transcript = createTranscriptStore(streaming)
  const outcome = (runPhase: PreviewMessage['runPhase']) =>
    act(async () =>
      transcript.setMessages((messages) =>
        messages.map((message) =>
          message.id === 'preview-2' ? { ...message, runPhase } : message,
        ),
      ),
    )
  await act(async () => root.render(thread(transcript)))
  drawn.length = 0

  await outcome('locallyStopped')
  expect(phases()).toEqual(['completed', 'completed', 'locallyStopped'])
  expect(drawn).toEqual(['Part'])
  // The partial answer stays and can be acted on.
  expect(answers()[2].querySelector('[aria-label="Regenerate"]')).not.toBeNull()

  await outcome('interrupted')
  expect(phases()).toEqual(['completed', 'completed', 'interrupted'])
  await outcome('failed')
  expect(phases()).toEqual(['completed', 'completed', 'failed'])
  await outcome('completed')
  expect(phases()).toEqual(['completed', 'completed', 'completed'])
  expect(drawn).toEqual(['Part', 'Part', 'Part', 'Part'])

  // A changed configuration takes the regenerate action away, there only.
  drawn.length = 0
  await act(async () =>
    root.render(thread(transcript, { canRegenerate: false })),
  )
  expect(host.querySelector('[aria-label="Regenerate"]')).toBeNull()
  expect(drawn).toEqual([])
})

it('renders only the answer being written when a chunk arrives', async () => {
  const transcript = createTranscriptStore(streaming)
  await act(async () => root.render(thread(transcript)))
  expect(drawn).toEqual(['Opening', 'First answer', 'Part'])
  drawn.length = 0
  const before = rows()
  await act(async () => transcript.setMessages(grow('Part two')))
  expect(drawn).toEqual(['Part two'])
  // The rows around it are the same elements, not new ones.
  expect(rows()).toEqual(before)
})

it('renders no answer when the pane hands over new handlers, and calls the latest', async () => {
  const transcript = createTranscriptStore(conversation)
  const first = { onRegenerate: vi.fn(), onViewReference: vi.fn() }
  const latest = { onRegenerate: vi.fn(), onViewReference: vi.fn() }
  await act(async () => root.render(thread(transcript, first)))
  drawn.length = 0
  // What an edit of the configuration does: the pane renders again.
  await act(async () => root.render(thread(transcript, latest)))
  expect(drawn).toEqual([])
  await act(async () =>
    host.querySelector<HTMLButtonElement>('[aria-label="Regenerate"]')!.click(),
  )
  await act(async () =>
    [...host.querySelectorAll('button')]
      .find((button) => button.textContent === 'Open source')!
      .click(),
  )
  expect(first.onRegenerate).not.toHaveBeenCalled()
  expect(first.onViewReference).not.toHaveBeenCalled()
  expect(latest.onRegenerate).toHaveBeenCalledOnce()
  expect(latest.onViewReference).toHaveBeenCalledExactlyOnceWith(source, [
    source,
  ])
})

it('preserves a partial turn when the next question starts', async () => {
  const transcript = createTranscriptStore<PreviewMessage>(
    streaming.map((message) =>
      message.id === 'preview-1'
        ? { ...message, runPhase: 'interrupted' }
        : message,
    ),
  )
  await act(async () => root.render(thread(transcript)))
  expect(phases()).toEqual(['completed', 'interrupted', 'running'])
  await act(async () => transcript.setMessages(grow('More')))
  expect(phases()).toEqual(['completed', 'interrupted', 'running'])
})
