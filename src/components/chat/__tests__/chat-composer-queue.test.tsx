import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import {
  ChatComposer,
  type ChatComposerProps,
  type ComposerState,
} from '../chat-composer'
import { stubChatDOM } from './chat-dom'

let root: Root
let host: HTMLDivElement
const send = vi.fn()
const stop = vi.fn()
const queue = vi.fn()
const running: ComposerState = { kind: 'running', stop }

const render = (
  value: string,
  options: Partial<ChatComposerProps> = { onQueue: queue },
) =>
  act(async () =>
    root.render(
      <ChatComposer
        value={value}
        onChange={() => undefined}
        onSubmit={send}
        state={running}
        placeholder="Message"
        {...options}
      />,
    ),
  )
const input = () => host.querySelector('textarea')!
const key = (name: string, options: KeyboardEventInit = {}) =>
  act(async () => {
    input().dispatchEvent(
      new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
        ...options,
      }),
    )
  })
const hint = () => host.querySelector<HTMLElement>('.chat-composer-hint')!
const queueSlot = () => host.querySelector<HTMLElement>('.composer-queue-slot')

beforeEach(async () => {
  stubChatDOM()
  await setProductLanguage('en-US')
  for (const mock of [send, stop, queue]) mock.mockReset()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

it('queues with Enter or the button while a reply runs, and sends once it is done', async () => {
  await render('next')
  await key('Enter')
  expect(queue).toHaveBeenCalledExactlyOnceWith('next')

  await act(async () => queueSlot()!.querySelector('button')!.click())
  expect(queue).toHaveBeenCalledTimes(2)
  expect(document.activeElement).toBe(input())
  expect(send).not.toHaveBeenCalled()

  await render('next', { onQueue: queue, state: { kind: 'ready' } })
  await key('Enter')
  expect(send).toHaveBeenCalledExactlyOnceWith('next')
  expect(queue).toHaveBeenCalledTimes(2)
})

it('changes nothing for a surface that does not queue', async () => {
  await render('next', {})
  expect(queueSlot()).toBeNull()
  await key('Enter')
  await key('Escape')
  expect(send).not.toHaveBeenCalled()
  expect(stop).not.toHaveBeenCalled()
  expect(hint().textContent).toBe(
    'Enter to send · Shift + Enter for a new line',
  )
  expect(hint().dataset.keys).toBeUndefined()
})

it('names the keys of each state', async () => {
  await render('')
  expect(hint().textContent).toBe('Esc to stop')
  expect(queueSlot()!.hasAttribute('inert')).toBe(true)
  await render('next')
  expect(hint().textContent).toBe('Enter to queue · Esc to stop')
  expect(queueSlot()!.hasAttribute('inert')).toBe(false)
  await render('next', { onQueue: queue, state: { kind: 'ready' } })
  expect(hint().textContent).toBe(
    'Enter to send · Shift + Enter for a new line',
  )
  // Hidden by CSS on touch screens.
  expect(hint().dataset.keys).toBe('true')
})

it('explains a draft that cannot be queued and announces it when Enter is refused', async () => {
  const blocked = { onQueue: queue, queueBlocked: 'Files cannot wait.' }
  await render('next', blocked)
  expect(hint().textContent).toBe('Files cannot wait.')
  expect(hint().querySelector('[role=alert]')).toBeNull()
  await key('Enter')
  expect(queue).not.toHaveBeenCalled()
  expect(hint().querySelector('[role=alert]')?.textContent).toBe(
    'Files cannot wait.',
  )
  // Writing on calms it down again.
  await render('next one', blocked)
  expect(hint().querySelector('[role=alert]')).toBeNull()
})

it('stops with Escape, except while an input method composes or a popup is open', async () => {
  await render('ni')
  const compose = (type: string) =>
    act(async () => {
      input().dispatchEvent(new CompositionEvent(type, { bubbles: true }))
    })
  await compose('compositionstart')
  await key('Escape')
  await compose('compositionend')
  await key('Escape', { isComposing: true })

  const popup = document.createElement('div')
  popup.setAttribute('role', 'listbox')
  document.body.append(popup)
  await key('Escape')
  popup.remove()
  expect(stop).not.toHaveBeenCalled()

  await key('Escape')
  expect(stop).toHaveBeenCalledOnce()
  await render('ni', { onQueue: queue, state: { kind: 'ready' } })
  await key('Escape')
  expect(stop).toHaveBeenCalledOnce()
})

it('does not queue the text of an unfinished composition', async () => {
  await render('ni')
  await act(async () => {
    input().dispatchEvent(
      new CompositionEvent('compositionstart', { bubbles: true }),
    )
  })
  await key('Enter')
  await act(async () => queueSlot()!.querySelector('button')!.click())
  expect(queue).not.toHaveBeenCalled()
})
