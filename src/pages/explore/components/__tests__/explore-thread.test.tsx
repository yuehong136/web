import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import {
  createExploreTranscript,
  type ExploreMessage,
} from '../../hooks/use-explore-conversation'
import { ExploreThread } from '../explore-thread'

/** Every answer body that rendered, by its text. */
const drawn = vi.hoisted(() => [] as string[])
vi.mock('../explore-chat-answer', () => ({
  ExploreChatAnswer: ({
    content,
    notice,
  }: {
    content: string
    notice: ReactNode
  }) => {
    drawn.push(content)
    return (
      <>
        <p>{content}</p>
        {notice}
      </>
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
  vi.unstubAllGlobals()
})

const conversation: ExploreMessage[] = [
  { id: 'q1', role: 'user', content: 'First question' },
  {
    id: 'a1',
    role: 'assistant',
    content: 'First answer',
    runPhase: 'completed',
  },
  { id: 'q2', role: 'user', content: 'Second question' },
  {
    id: 'a2',
    role: 'assistant',
    content: 'Second answer',
    runPhase: 'completed',
  },
]

it('offers copy, read aloud and regenerate, and no feedback that is never saved', async () => {
  const regenerate = vi.fn()
  await act(async () =>
    root.render(
      <ExploreThread
        transcript={createExploreTranscript(conversation)}
        isStreaming={false}
        onCopy={() => {}}
        onRegenerate={regenerate}
      />,
    ),
  )
  const labels = [...host.querySelectorAll('button')].map((button) =>
    button.getAttribute('aria-label'),
  )
  expect(labels).toContain('Read aloud')
  expect(labels.filter((label) => label === 'Regenerate')).toHaveLength(2)
  // Thumbs up/down only showed a toast; the web never sent the feedback.
  expect(labels).not.toContain('Good answer')
  expect(labels).not.toContain('Bad answer')
  const regenerateButtons = [
    ...host.querySelectorAll<HTMLButtonElement>('[aria-label="Regenerate"]'),
  ]
  await act(async () => regenerateButtons[1].click())
  expect(regenerate).toHaveBeenCalledWith(3)
})

it('says what becomes of an unfinished answer, and nothing where none arrived', async () => {
  const notice = async (answer: Partial<ExploreMessage>) => {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <ExploreThread
            transcript={createExploreTranscript([
              { id: 'q', role: 'user', content: 'Question' },
              {
                id: 'a',
                role: 'assistant',
                content: 'Half an',
                runPhase: 'locallyStopped',
                ...answer,
              },
            ])}
            isStreaming={false}
            onCopy={() => {}}
            onRegenerate={() => {}}
          />
        </MemoryRouter>,
      ),
    )
    return host.querySelector('[data-run-notice]')?.textContent
  }
  const unsaved =
    'Unfinished replies aren’t saved. Copy what you need, or ask again.'
  expect(await notice({ turn: { id: 'q' } })).toBe(
    `Stopped receiving the reply.${unsaved}Retry`,
  )
  expect(await notice({ turn: { id: 'q' }, runPhase: 'interrupted' })).toBe(
    `Generation did not finish.${unsaved}Retry`,
  )
  // Without an app not even a finished reply is stored.
  expect(await notice({})).toBe(
    'Stopped receiving the reply.What arrived stays only while this page is open. Copy what you need, or ask again.Retry',
  )
  expect(await notice({ turn: { id: 'q' }, content: '' })).toBe(
    'Stopped receiving the reply.Retry',
  )
})

it('keeps only the latest answer’s actions visible and marks each question as a turn', async () => {
  await act(async () =>
    root.render(
      <ExploreThread
        transcript={createExploreTranscript(conversation)}
        isStreaming={false}
        onCopy={() => {}}
        onRegenerate={() => {}}
      />,
    ),
  )
  const answers = [...host.querySelectorAll('[data-message-role="assistant"]')]
  expect(
    answers.map((answer) =>
      answer
        .querySelector('.chat-message-actions')
        ?.hasAttribute('data-persistent'),
    ),
  ).toEqual([false, true])
  expect(
    [...host.querySelectorAll('[data-turn-id]')].map(
      (turn) => turn.textContent,
    ),
  ).toEqual(['First question', 'Second question'])
  // Two turns are not long enough for the turn rail
  expect(host.querySelector('[data-turn-rail]')).toBeNull()
})

const streaming: ExploreMessage[] = [
  ...conversation.slice(0, 3),
  { id: 'a2', role: 'assistant', content: 'Part', runPhase: 'running' },
]

it('hides the actions of the answer that is still streaming', async () => {
  await act(async () =>
    root.render(
      <ExploreThread
        transcript={createExploreTranscript(streaming)}
        isStreaming
        onCopy={() => {}}
        onRegenerate={() => {}}
      />,
    ),
  )
  const answers = [...host.querySelectorAll('[data-message-role="assistant"]')]
  expect(answers[1].querySelector('.chat-message-actions')).toBeNull()
  expect(answers[0].querySelector('.chat-message-actions')).not.toBeNull()
})

it('renders only the answer being written when a chunk arrives', async () => {
  const transcript = createExploreTranscript(streaming)
  await act(async () =>
    root.render(
      <ExploreThread
        transcript={transcript}
        isStreaming
        onCopy={() => {}}
        onRegenerate={() => {}}
      />,
    ),
  )
  expect(drawn).toEqual(['First answer', 'Part'])
  drawn.length = 0
  const questions = [...host.querySelectorAll('[data-turn-id]')]
  await act(async () =>
    transcript.setMessages((previous) =>
      previous.map((message) =>
        message.id === 'a2' ? { ...message, content: 'Part two' } : message,
      ),
    ),
  )
  expect(drawn).toEqual(['Part two'])
  // The rows around it are the same elements, not new ones.
  expect([...host.querySelectorAll('[data-turn-id]')]).toEqual(questions)
})

it('renders no answer when the page hands over new handlers, and calls the latest', async () => {
  const transcript = createExploreTranscript(conversation)
  const first = vi.fn()
  const latest = vi.fn()
  const thread = (onRegenerate: (index: number) => void) => (
    <ExploreThread
      transcript={transcript}
      isStreaming={false}
      onCopy={() => {}}
      onRegenerate={onRegenerate}
    />
  )
  await act(async () => root.render(thread(first)))
  drawn.length = 0
  // What a key press in the composer does: the page renders again.
  await act(async () => root.render(thread(latest)))
  expect(drawn).toEqual([])
  await act(async () =>
    host.querySelector<HTMLButtonElement>('[aria-label="Regenerate"]')!.click(),
  )
  expect(first).not.toHaveBeenCalled()
  expect(latest).toHaveBeenCalledWith(1)
})

it('keeps a question and an answer apart when stored history gives them one id', async () => {
  const regenerate = vi.fn()
  await act(async () =>
    root.render(
      <ExploreThread
        transcript={createExploreTranscript([
          { id: 'turn-1', role: 'user', content: 'Stored question' },
          { id: 'turn-1', role: 'assistant', content: 'Stored answer' },
          { role: 'user', content: 'No id question' },
          { role: 'assistant', content: 'No id answer' },
        ])}
        isStreaming={false}
        onCopy={() => {}}
        onRegenerate={regenerate}
      />,
    ),
  )
  expect(
    [...host.querySelectorAll('[data-message-id]')].map((row) =>
      row.getAttribute('data-message-id'),
    ),
  ).toEqual(['user_turn-1', 'assistant_turn-1', 'user_2', 'assistant_3'])
  expect(drawn).toEqual(['Stored answer', 'No id answer'])
  const buttons = host.querySelectorAll<HTMLButtonElement>(
    '[aria-label="Regenerate"]',
  )
  await act(async () => buttons[1].click())
  expect(regenerate).toHaveBeenCalledWith(3)
})
