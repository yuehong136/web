import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { withQuote } from '@/lib/chat/quoted-question'
import { setProductLanguage } from '@/locales/i18n'
import { MessageQueue, type MessageQueueProps } from '../message-queue'

let root: Root
let host: HTMLDivElement
const handlers = {
  onSendNow: vi.fn(),
  onEdit: vi.fn(),
  onRemove: vi.fn(),
  onResume: vi.fn(),
  focusComposer: vi.fn(),
}
const two = { id: '2', text: 'second' }
const three = { id: '3', text: 'third' }

const render = (
  items: MessageQueueProps['items'],
  options: Partial<MessageQueueProps> = {},
) =>
  act(async () =>
    root.render(
      <MessageQueue
        items={items}
        paused={false}
        running
        {...handlers}
        {...options}
      />,
    ),
  )
const rows = () => [...host.querySelectorAll('li')]
const status = () => host.querySelector('output')!.textContent
const button = (scope: ParentNode, name: string) =>
  scope.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  Object.values(handlers).forEach((handler) => handler.mockReset())
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('takes no room while empty, then lists each message with its own actions', async () => {
  await render([])
  expect(host.querySelector('section')).toBeNull()
  expect(status()).toBe('')

  await render([two, three])
  expect(host.querySelector('section')?.getAttribute('aria-label')).toBe(
    'Queued messages',
  )
  expect(status()).toContain('2 messages queued')
  const [, last] = rows()
  const send = button(last, 'Stop this reply and send now')
  expect(
    document.getElementById(send.getAttribute('aria-describedby')!)
      ?.textContent,
  ).toBe('third')
  await act(async () => send.click())
  expect(handlers.onSendNow).toHaveBeenCalledExactlyOnceWith('3')
  await act(async () => button(last, 'Edit in the message box').click())
  expect(handlers.onEdit).toHaveBeenCalledExactlyOnceWith('3')
})

it('lists the question of a message with a quote, and says it has one', async () => {
  await render([{ id: '2', text: withQuote('A long passage', 'Why?') }])
  const [row] = rows()
  expect(row.textContent).toBe('With a quote: Why?')
  expect(row.querySelector('[title]')?.getAttribute('title')).toBe(
    '> A long passage\n\nWhy?',
  )
})

it('says why the queue is on hold and lets the reader go on', async () => {
  await render([two], { paused: true, running: false })
  expect(status()).toBe(
    'The last reply didn’t finish, so the queue is on hold.',
  )
  expect(button(rows()[0], 'Send now')).not.toBeNull()
  const resume = [...host.querySelectorAll('button')].find(
    ({ textContent }) => textContent === 'Resume queue',
  )!
  await act(async () => resume.click())
  expect(handlers.onResume).toHaveBeenCalledOnce()
  expect(handlers.focusComposer).toHaveBeenCalledOnce()
})

it('keeps the focus in the list, then hands it to the draft', async () => {
  await render([two, three])
  await act(async () => button(rows()[0], 'Don’t send').click())
  expect(handlers.onRemove).toHaveBeenCalledExactlyOnceWith('2')
  expect(document.activeElement).toBe(button(rows()[1], 'Don’t send'))

  await render([three])
  expect(rows().map(({ textContent }) => textContent)).toEqual(['third'])
  await act(async () => button(rows()[0], 'Don’t send').click())
  expect(handlers.focusComposer).toHaveBeenCalledOnce()
})

it('lets a message that left finish its motion in place, out of reach', async () => {
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', {
    configurable: true,
    value: () => [{}],
  })
  try {
    await render([two, three])
    await render([three])
    const [leaving, staying] = rows()
    expect(leaving.textContent).toBe('second')
    expect(leaving.hasAttribute('inert')).toBe(true)
    expect(staying.hasAttribute('inert')).toBe(false)
    expect(status()).toContain('1 message queued')

    // React picks the prefixed event name from jsdom's style object.
    await act(async () => {
      for (const type of ['animationend', 'webkitAnimationEnd'])
        leaving.dispatchEvent(new Event(type, { bubbles: true }))
    })
    expect(rows()).toEqual([staying])
  } finally {
    Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations')
  }
})
