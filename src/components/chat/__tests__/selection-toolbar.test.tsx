import { act, useRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QUOTE_LIMIT } from '@/lib/chat/quoted-question'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import { setProductLanguage } from '@/locales/i18n'
import { SelectionToolbar } from '../selection-toolbar'

vi.mock('@/lib/clipboard', () => ({ copyToClipboardWithFeedback: vi.fn() }))

const onAsk = vi.fn()
let root: Root
let host: HTMLDivElement

function Thread() {
  const thread = useRef<HTMLDivElement>(null)
  return (
    <div ref={thread}>
      <div role="log" tabIndex={0}>
        <div data-answer-text>
          <p id="a">The limit is 500 a night.</p>
          <p id="long">{'x'.repeat(QUOTE_LIMIT + 20)}</p>
        </div>
      </div>
      <SelectionToolbar rootRef={thread} onAsk={onAsk} />
      <textarea />
    </div>
  )
}
const toolbar = () => host.querySelector<HTMLElement>('[role="toolbar"]')
const buttons = () => [...toolbar()!.querySelectorAll('button')]
const log = () => host.querySelector<HTMLElement>('[role="log"]')!
const wait = (time: number) =>
  act(async () => void (await vi.advanceTimersByTimeAsync(time)))
const fire = (target: EventTarget, event: Event) =>
  act(async () => void target.dispatchEvent(event))
const pointer = (
  type: string,
  pointerType = 'mouse',
  target: Element = log(),
) =>
  fire(
    target,
    Object.assign(new Event(type, { bubbles: true }), { pointerType }),
  )
const key = async (name: string, options: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent('keydown', {
    key: name,
    bubbles: true,
    cancelable: true,
    ...options,
  })
  await fire(document.activeElement ?? document.body, event)
  return event
}
const select = (selector: string, from = 0, to?: number) => {
  const text = host.querySelector(selector)!.firstChild as Text
  document.getSelection()!.setBaseAndExtent(text, from, text, to ?? text.length)
  return fire(document, new Event('selectionchange'))
}
const drag = async (selector = '#a', pointerType = 'mouse') => {
  await pointer('pointerdown', pointerType)
  await select(selector, 0, selector === '#a' ? 16 : undefined)
  await wait(1000)
  expect(toolbar()).toBeNull()
  await pointer('pointerup', pointerType)
  await wait(0)
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  Range.prototype.getClientRects = () =>
    [new DOMRect(40, 100, 120, 20)] as unknown as DOMRectList
  onAsk.mockReset()
  vi.mocked(copyToClipboardWithFeedback).mockReset()
  await setProductLanguage('en-US')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(<Thread />))
})
afterEach(async () => {
  document.getSelection()!.removeAllRanges()
  await act(async () => root.unmount())
  host.remove()
  Reflect.deleteProperty(Range.prototype, 'getClientRects')
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('comes up once the selection is made, and leaves focus and selection alone', async () => {
  log().focus()
  await drag()
  expect(toolbar()?.getAttribute('aria-label')).toBe('Selected text')
  expect(buttons().map(({ textContent }) => textContent)).toEqual([
    'Ask about this',
    'Copy',
  ])
  expect(host.querySelector('output')?.textContent).toBe(
    'Press Tab to ask about the selected text or copy it',
  )
  expect(document.activeElement).toBe(log())
  // A press on the toolbar neither moves the focus nor counts as a new click.
  await pointer('pointerdown', 'mouse', buttons()[0])
  const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
  await fire(buttons()[0], press)
  expect(press.defaultPrevented).toBe(true)
  expect(document.getSelection()!.toString()).toBe('The limit is 500')
  await act(async () => buttons()[0].click())
  expect(onAsk).toHaveBeenCalledExactlyOnceWith('The limit is 500')
  expect(toolbar()).toBeNull()
})

it('copies all of a long selection but quotes only the start of it', async () => {
  await drag('#long')
  await act(async () => buttons()[1].click())
  expect(vi.mocked(copyToClipboardWithFeedback).mock.calls[0][0]).toHaveLength(
    QUOTE_LIMIT + 20,
  )
  await drag('#long')
  await act(async () => buttons()[0].click())
  expect(onAsk.mock.calls[0][0]).toHaveLength(QUOTE_LIMIT)
})

it('leaves touch selections to the system menu', async () => {
  await drag('#a', 'touch')
  await wait(1000)
  expect(toolbar()).toBeNull()
})

it.each([
  ['the thread scrolls', () => fire(log(), new Event('scroll'))],
  ['the window is resized', () => fire(window, new Event('resize'))],
  ['the selection changes', () => select('#a', 0, 3)],
  ['the reader clicks elsewhere', () => pointer('pointerdown')],
])('goes away when %s', async (_, change) => {
  await drag()
  expect(toolbar()).not.toBeNull()
  await change()
  expect(toolbar()).toBeNull()
})

it('does not come back for a press that leaves the selection as it was', async () => {
  await drag()
  await key('Escape')
  await pointer('pointerdown')
  await pointer('pointerup')
  await wait(1000)
  expect(document.getSelection()!.toString()).toBe('The limit is 500')
  expect(toolbar()).toBeNull()
})

it('stays while something else scrolls', async () => {
  await drag()
  await fire(host.querySelector('textarea')!, new Event('scroll'))
  expect(toolbar()).not.toBeNull()
})

it('is reached with Tab after a selection made with the keyboard', async () => {
  log().focus()
  await key('ArrowRight', { shiftKey: true })
  await select('#a', 0, 3)
  await wait(100)
  await select('#a', 0, 9)
  await wait(200)
  expect(toolbar()).toBeNull()
  await wait(100)
  expect((await key('Tab')).defaultPrevented).toBe(true)
  expect(document.activeElement).toBe(buttons()[0])
  await key('ArrowRight')
  expect(document.activeElement).toBe(buttons()[1])
  await key('ArrowRight')
  expect(document.activeElement).toBe(buttons()[0])
  // Escape is not passed on: the composer would stop a reply with it.
  const passed = vi.fn()
  host.addEventListener('keydown', passed)
  await key('Escape', { isComposing: true })
  expect(toolbar()).not.toBeNull()
  passed.mockClear()
  await key('Escape')
  expect(passed).not.toHaveBeenCalled()
  expect(toolbar()).toBeNull()
  expect(document.activeElement).toBe(log())
})

it('makes way when the focus goes to something opened over the thread', async () => {
  log().tabIndex = 0
  log().focus()
  await drag()
  const card = document.body.appendChild(document.createElement('button'))
  await act(async () => card.focus())
  expect(toolbar()).toBeNull()
  // Escape and Tab belong to the card now.
  expect((await key('Tab')).defaultPrevented).toBe(false)
  expect((await key('Escape')).defaultPrevented).toBe(false)
  card.remove()
})

it('goes away when the thread gets another width, as the sidebar closes', async () => {
  let width = 600
  let resized = () => {}
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback
      }
      observe() {}
      disconnect() {}
    },
  )
  Object.defineProperty(host.firstElementChild, 'clientWidth', {
    get: () => width,
  })
  await drag()
  // The first report comes with observing.
  await act(async () => resized())
  expect(toolbar()).not.toBeNull()
  width = 860
  await act(async () => resized())
  expect(toolbar()).toBeNull()
})

it('leaves Tab alone while something is being written', async () => {
  await drag()
  host.querySelector('textarea')!.focus()
  expect((await key('Tab')).defaultPrevented).toBe(false)
})
