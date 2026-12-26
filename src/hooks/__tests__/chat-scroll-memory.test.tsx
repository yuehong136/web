import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ChatScrollViewport } from '@/components/patterns/chat/chat-scroll-viewport'
import type {
  ChatScrollMemory,
  ChatScrollPosition,
} from '../chat-scroll-position'
import { CHAT_ANCHOR_SPACE_VAR } from '../use-chat-scroll-follow'

/** Rows of the log, top to bottom; the first of each pair is a question. */
interface Row {
  id: string
  height: number
}
const VIEW = 400
const observers = new Set<ResizeObserverCallback>()
let rows: Row[] = []
let scrollTop = 0
let kept: ChatScrollPosition | null = null
const memory: ChatScrollMemory = {
  read: () => kept,
  write: (position) => {
    kept = position
  },
}
let host: HTMLDivElement
let root: Root

const heightOf = (list: Row[]) =>
  list.reduce((sum, { height }) => sum + height, 0)
const topOf = (id: string) =>
  heightOf(
    rows.slice(
      0,
      rows.findIndex((row) => row.id === id),
    ),
  )
const space = () =>
  Number.parseFloat(
    host
      .querySelector<HTMLElement>('[data-chat-anchor-space]')
      ?.style.getPropertyValue(CHAT_ANCHOR_SPACE_VAR) ?? '',
  ) || 0
const scrollHeight = () => Math.max(VIEW, heightOf(rows) + space())
const clamp = (top: number) => Math.min(Math.max(0, top), scrollHeight() - VIEW)
/** Where a row is in the view, in px from its top. */
const inView = (id: string) => topOf(id) - scrollTop

const open = async (pending = false) => {
  root = createRoot(host)
  await act(async () =>
    root.render(
      <ChatScrollViewport
        anchorKey={rows.at(-2)?.id}
        pending={pending}
        memory={memory}
      >
        {rows.map(({ id }, index) => (
          <p
            key={id}
            data-message-id={id}
            data-turn-id={index % 2 ? undefined : id}
          >
            {id}
          </p>
        ))}
      </ChatScrollViewport>,
    ),
  )
}
const leave = async () => {
  await act(async () => root.unmount())
  // The browser gives a new element no scroll offset.
  scrollTop = 0
}
const layout = async (next: Row[]) => {
  rows = next
  scrollTop = clamp(scrollTop)
  await act(async () =>
    observers.forEach((notify) => notify([], {} as ResizeObserver)),
  )
}
const read = async (top: number) => {
  scrollTop = clamp(top)
  await act(async () =>
    host.querySelector('[role=log]')!.dispatchEvent(new Event('scroll')),
  )
}
const thread = (...heights: number[]): Row[] =>
  heights.map((height, index) => ({
    id: `${index % 2 ? 'a' : 'q'}${Math.floor(index / 2) + 1}`,
    height,
  }))

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private callback: ResizeObserverCallback) {
        observers.add(callback)
      }
      observe() {}
      unobserve() {}
      disconnect() {
        observers.delete(this.callback)
      }
    },
  )
  kept = null
  scrollTop = 0
  Object.defineProperties(HTMLElement.prototype, {
    scrollTop: {
      configurable: true,
      get: () => scrollTop,
      set: (value: number) => {
        scrollTop = clamp(value)
      },
    },
    scrollHeight: { configurable: true, get: scrollHeight },
    clientHeight: { configurable: true, get: () => VIEW },
    scrollTo: {
      configurable: true,
      value(this: HTMLElement, { top = scrollTop }: ScrollToOptions) {
        scrollTop = clamp(top)
        this.dispatchEvent(new Event('scroll'))
        this.dispatchEvent(new Event('scrollend'))
      },
    },
    getBoundingClientRect: {
      configurable: true,
      value(this: HTMLElement) {
        const row = rows.find(({ id }) => id === this.dataset.messageId)
        const isContent =
          this.parentElement?.getAttribute('role') === 'log' &&
          !this.hasAttribute('data-chat-anchor-space')
        const [y, height] = row
          ? [inView(row.id), row.height]
          : isContent
            ? [-scrollTop, heightOf(rows)]
            : [0, VIEW]
        return DOMRect.fromRect({ x: 0, y, width: 600, height })
      },
    },
  })
  host = document.createElement('div')
  document.body.append(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  for (const property of [
    'scrollTop',
    'scrollHeight',
    'clientHeight',
    'scrollTo',
    'getBoundingClientRect',
  ])
    Reflect.deleteProperty(HTMLElement.prototype, property)
  vi.unstubAllGlobals()
})

it('puts the row back that was being read, even before the rows have their height', async () => {
  rows = thread(40, 900, 40, 900)
  await open()
  await read(700)
  expect(inView('q2')).toBe(240)
  await leave()

  // Long rows are laid out at an estimate first, too short to scroll that far.
  rows = thread(40, 100, 40, 100)
  await open()
  await layout(thread(40, 900, 40, 900))
  expect(inView('q2')).toBe(240)

  // A chart in an answer above arrives last of all.
  await layout(thread(60, 940, 40, 900))
  expect(inView('q2')).toBe(240)

  // From then on the reader's own scrolling counts again.
  window.dispatchEvent(new Event('wheel'))
  await read(200)
  await layout(thread(40, 900, 40, 1200))
  expect(scrollTop).toBe(200)
})

it('finds its way back into the middle of a long answer', async () => {
  rows = thread(40, 3000)
  await open()
  await read(1200)
  await leave()
  rows = thread(40, 1500)
  await open()
  await layout(thread(40, 3000))
  expect(scrollTop).toBe(1200)
})

it('holds the newest question on top while its answer goes on', async () => {
  rows = thread(40, 900, 40, 0)
  await open(true)
  expect(inView('q2')).toBeLessThan(40)
  const top = inView('q2')
  await layout(thread(40, 900, 40, 300))
  await leave()

  rows = thread(40, 900, 40, 700)
  await open(true)
  expect(inView('q2')).toBe(top)
})

it('opens a thread that was at its end at the end again', async () => {
  rows = thread(40, 900)
  await open()
  expect(kept).toBeNull()
  await read(540)
  await leave()
  rows = thread(40, 1500)
  await open()
  expect(scrollTop).toBe(1140)
})

it('shows a question asked in the meantime instead of the old place', async () => {
  rows = thread(40, 900)
  await open()
  await read(540)
  await leave()
  // A queued message went out while the thread was not on screen.
  rows = thread(40, 900, 40, 0)
  await open(true)
  expect(inView('q2')).toBeLessThan(40)
})

it('ignores the place in another thread', async () => {
  kept = { anchorKey: 'x1', at: 'read', row: { id: 'x2', offset: -50 } }
  rows = thread(40, 900)
  await open()
  expect(scrollTop).toBe(540)
})
