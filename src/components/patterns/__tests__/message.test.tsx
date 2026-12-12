import { act, createRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import {
  TranscriptList,
  TranscriptRow,
} from '@/components/chat/chat-transcript'
import { setProductLanguage } from '@/locales/i18n'
import { MessageAction } from '../chat/message'

let host: HTMLDivElement
let root: Root
beforeEach(async () => {
  stubChatDOM()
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

it('aligns the named articles, keeping the body and controls together beside the avatar', async () => {
  await act(async () =>
    root.render(
      <TranscriptList>
        <TranscriptRow
          id="question"
          from="user"
          avatar={<span aria-hidden="true">Q</span>}
          body="Which row?"
          meta="12:10"
        />
        <TranscriptRow
          id="reply"
          from="assistant"
          phase="running"
          body="Row 2"
        />
      </TranscriptList>,
    ),
  )
  const [question, reply] = host.querySelectorAll<HTMLElement>(
    'article[data-slot="message"]',
  )
  expect(question.getAttribute('aria-label')).toBe('You')
  expect(question.dataset.align).toBe('end')
  expect(question.closest('[data-turn-id]')?.getAttribute('data-turn-id')).toBe(
    'question',
  )
  const avatar = question.querySelector(':scope > [data-slot="message-avatar"]')
  expect(avatar?.textContent).toBe('Q')
  const bubble = question.querySelector(
    '[data-slot="bubble"][data-align="end"]',
  )
  expect(
    bubble?.querySelector('[data-slot="bubble-content"]')?.textContent,
  ).toBe('Which row?')
  expect(reply.querySelector('[data-slot="bubble"]')).toBeNull()
  const column = avatar?.nextElementSibling
  expect(
    column?.querySelector('[data-slot="message-content"]')?.textContent,
  ).toBe('Which row?')
  expect(
    column?.querySelector('[data-slot="message-footer"]')?.textContent,
  ).toBe('12:10')

  expect(reply.getAttribute('aria-label')).toBe('Assistant')
  expect(reply.dataset.align).toBe('start')
  expect(reply.children).toHaveLength(1)
  const body = reply.querySelector(':scope > [data-slot="message-content"]')
  expect(body?.getAttribute('aria-busy')).toBe('true')
  expect(body?.textContent).toBe('Row 2')
})

it('keeps the focused action mounted when a newer answer takes over the persistent controls', async () => {
  const copy = vi.fn()
  const button = createRef<HTMLButtonElement>()
  const render = (done: boolean) =>
    act(async () =>
      root.render(
        <TranscriptList>
          <TranscriptRow
            id="first"
            from="assistant"
            body="First answer"
            persistent={!done}
            actions={<MessageAction label="Copy" ref={button} onClick={copy} />}
          />
          <TranscriptRow
            id="next"
            from="assistant"
            phase={done ? 'completed' : 'running'}
            body={done ? 'Second answer' : 'Second'}
            persistent={done}
            actions={done && <MessageAction label="Retry" />}
          />
        </TranscriptList>,
      ),
    )
  await render(false)
  const original = button.current!
  const footer = original.closest('[data-slot="message-footer"]')!
  expect(footer.hasAttribute('data-persistent')).toBe(true)
  expect(original.type).toBe('button')
  expect(original.getAttribute('aria-label')).toBe('Copy')
  await act(async () => original.focus())
  await render(true)
  expect(button.current).toBe(original)
  expect(document.activeElement).toBe(original)
  expect(footer.hasAttribute('data-persistent')).toBe(false)
  expect(
    host.querySelector('[data-persistent] button')?.getAttribute('aria-label'),
  ).toBe('Retry')
  expect(host.querySelector('[aria-busy="true"]')).toBeNull()
  await act(async () => original.click())
  expect(copy).toHaveBeenCalledOnce()
})
