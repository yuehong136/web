import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import {
  createRuntimeRows,
  type RuntimeRows,
} from '../../features/runtime-workbench/runtime-transcript'
import { ShareChatViewport } from '../share-chat-viewport'

let root: Root
let host: HTMLDivElement
let log: HTMLDivElement
let rows: RuntimeRows
let height: number
let notify: () => void
const jump = () =>
  host.querySelector<HTMLButtonElement>('[data-chat-jump-to-latest]')

function render({
  running = false,
  sessionId = null,
  widget = false,
}: { running?: boolean; sessionId?: string | null; widget?: boolean } = {}) {
  return act(async () =>
    root.render(
      <ShareChatViewport
        rows={rows}
        running={running}
        sessionId={sessionId}
        widget={widget}
      >
        <p data-turn-id="question">Question</p>
        {running ? <p>Working</p> : <button>Continue</button>}
      </ShareChatViewport>,
    ),
  )
}

async function resize(nextHeight: number) {
  height = nextHeight
  await act(async () => notify())
}

async function readAt(top: number) {
  log.scrollTop = top
  await act(async () => log.dispatchEvent(new Event('scroll')))
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        notify = callback
      }
      observe() {}
      disconnect() {}
    },
  )
  await setProductLanguage('en-US')
  rows = createRuntimeRows()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await render()
  log = host.querySelector<HTMLDivElement>('[role="log"]')!
  const content = log.firstElementChild!
  Object.defineProperties(log, {
    clientHeight: { value: 300 },
    scrollHeight: { get: () => height },
    scrollTo: {
      value: ({ top }: ScrollToOptions) => {
        log.scrollTop = top ?? 0
        log.dispatchEvent(new Event('scroll'))
        log.dispatchEvent(new Event('scrollend'))
      },
    },
  })
  vi.spyOn(content, 'getBoundingClientRect').mockImplementation(() =>
    DOMRect.fromRect({ y: -log.scrollTop, height }),
  )
  await resize(700)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  rows.dispose()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('follows a submitted question to the end of a growing answer and its input form', async () => {
  expect(log.scrollTop).toBe(400)
  expect(log.getAttribute('aria-label')).toBe('Conversation messages')
  await readAt(60)
  expect(jump()?.textContent).toBe('Jump to latest')
  await act(async () =>
    rows.setMessages([
      { role: 'user', id: 'next', content: 'Another question' },
    ]),
  )
  expect(log.scrollTop).toBe(400)
  await render({ running: true })
  expect(log.getAttribute('aria-busy')).toBe('true')
  await resize(980)
  expect(log.scrollTop).toBe(680)
  await render({ sessionId: 'first' })
  await resize(1300)
  expect(log.scrollTop).toBe(1000)
  expect(log.hasAttribute('aria-busy')).toBe(false)
  expect(jump()).toBeNull()
})

it('leaves the reader in place on the first session id, streaming and completion until they jump back', async () => {
  await render({ running: true })
  await readAt(60)
  await render({ running: true, sessionId: 'first' })
  await resize(940)
  await render({ sessionId: 'first' })
  await resize(1140)
  expect(log.scrollTop).toBe(60)
  expect(jump()?.textContent).toBe('New content below')
  await act(async () => jump()!.click())
  expect(document.activeElement).toBe(log)
  expect(log.scrollTop).toBe(840)
  expect(jump()).toBeNull()
  await resize(1200)
  expect(log.scrollTop).toBe(900)
})

it('resumes on another session or a run with no user message', async () => {
  await render({ sessionId: 'first' })
  await readAt(40)
  await render({ sessionId: 'second' })
  expect(log.scrollTop).toBe(400)
  await readAt(40)
  await render({ sessionId: 'second', running: true })
  expect(log.scrollTop).toBe(400)
})

it('forwards outward wheel events only at the widget edges and detaches on exit', async () => {
  const post = vi
    .spyOn(window.parent, 'postMessage')
    .mockImplementation(() => {})
  const wheel = (deltaY: number) => {
    const event = new WheelEvent('wheel', {
      deltaY,
      bubbles: true,
      cancelable: true,
    })
    log.firstElementChild!.dispatchEvent(event)
    return event.defaultPrevented
  }
  expect(wheel(30)).toBe(false)
  await render({ widget: true })
  expect(wheel(30)).toBe(true)
  expect(wheel(-10)).toBe(false)
  await readAt(120)
  expect(wheel(12)).toBe(false)
  expect(wheel(-12)).toBe(false)
  await readAt(0)
  expect(wheel(10)).toBe(false)
  expect(wheel(-20)).toBe(true)
  await render()
  expect(wheel(-30)).toBe(false)
  expect(post.mock.calls).toEqual([
    [{ type: 'SCROLL_PASSTHROUGH', deltaY: 30 }, '*'],
    [{ type: 'SCROLL_PASSTHROUGH', deltaY: -20 }, '*'],
  ])
})
