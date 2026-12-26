import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { SearchApp, SearchTurn } from '@/types/search'
import {
  forgetSearchApp,
  resetSearchSessions,
  useSearchSession,
  type SearchSession,
} from '../search-session'
import { useSessionScroll } from '../use-session-scroll'

const app = (id: string) => ({ id, tenant_id: 'tenant' }) as SearchApp
const rounds = (count: number, partial: Partial<SearchTurn> = {}) =>
  Array.from(
    { length: count },
    (_, index) => ({ id: `turn-${index}`, ...partial }) as SearchTurn,
  )

let root: Root
let host: HTMLDivElement
let session: SearchSession
const seen = (value: SearchSession) => {
  session = value
}
function Page({ id }: { id: string }) {
  seen(useSearchSession(app(id)))
  return null
}
const open = (id: string) =>
  act(async () => root.render(<Page key={id} id={id} />))
const leave = () => act(async () => root.render(null))
/** Opens an app, gives it rounds and leaves it for another page. */
async function visit(id: string, turns: SearchTurn[]) {
  await open(id)
  await act(async () => session.transcript.setMessages(turns))
  await leave()
}
const kept = async (id: string) => {
  await open(id)
  const { length } = session.transcript.getMessages()
  await leave()
  return length
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  resetSearchSessions()
  host.remove()
  delete document.documentElement.dataset.clientRuntime
  vi.unstubAllGlobals()
})

it('keeps the sessions opened last, and lets go of nothing that is still being answered', async () => {
  await visit('running', rounds(1, { isStreaming: true }))
  for (let index = 0; index < 9; index++) await visit(`app-${index}`, rounds(1))
  expect(await kept('app-8')).toBe(1)
  expect(await kept('app-3')).toBe(1)
  expect(await kept('app-0')).toBe(0)
  expect(await kept('running')).toBe(1)
})

it('bounds the rounds kept in all sessions, never those of the session just left', async () => {
  await visit('old', rounds(30))
  await visit('recent', rounds(30))
  await visit('long', rounds(45))
  expect(await kept('long')).toBe(45)
  expect(await kept('recent')).toBe(30)
  expect(await kept('old')).toBe(0)
  await visit('longer', rounds(200))
  expect(await kept('longer')).toBe(200)
})

it('ends the session of an app that can no longer be opened, with its run', async () => {
  await visit('gone', rounds(1))
  await visit('other', rounds(1))
  await open('gone')
  const run = new AbortController()
  session.run = run
  session.draft.setState('Unsent', true)
  await leave()
  forgetSearchApp('gone')
  expect(run.signal.aborted).toBe(true)
  expect(session.run).toBeNull()
  await open('gone')
  expect(session.transcript.getMessages()).toEqual([])
  expect(session.draft.getState()).toBe('')
  expect(await kept('other')).toBe(1)
})

it('asks before the tab closes only while there are rounds, and never in the desktop shell', async () => {
  const asks = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }
  await open('app')
  session.draft.setState('Only a draft', true)
  expect(asks()).toBe(false)
  await act(async () => session.transcript.setMessages(rounds(1)))
  expect(asks()).toBe(true)
  document.documentElement.dataset.clientRuntime = 'desktop'
  expect(asks()).toBe(false)
  delete document.documentElement.dataset.clientRuntime
  await act(async () => session.transcript.setMessages([]))
  expect(asks()).toBe(false)
})

it('opens the rounds at the place they were left, and holds it only until the reader acts', async () => {
  let resized!: () => void
  const disconnect = vi.fn()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback
      }
      observe() {}
      disconnect = disconnect
    },
  )
  /** Every round is this high; the view shows 400 of them at a time. */
  let height = 300
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      const view = host.querySelector('main')!
      const index = [...view.querySelectorAll('section')].indexOf(this)
      return index < 0
        ? new DOMRect(0, 0, 100, 400)
        : new DOMRect(0, index * height - view.scrollTop, 100, height)
    },
  )
  function Rounds() {
    const current = useSearchSession(app('app'))
    seen(current)
    return (
      <main ref={useSessionScroll(current)}>
        <div>
          {rounds(4).map(({ id }) => (
            <section key={id} data-message-id={id} />
          ))}
        </div>
      </main>
    )
  }
  const view = () => host.querySelector('main')!
  await act(async () => root.render(<Rounds />))
  await act(async () => session.transcript.setMessages(rounds(4)))
  expect(view().scrollTop).toBe(0)
  view().scrollTop = 550
  await leave()

  // The third round began 50 below the top. It does again, although the ones
  // above it are higher now, and get higher still.
  height = 320
  await act(async () => root.render(<Rounds />))
  expect(view().scrollTop).toBe(590)
  height = 350
  resized()
  expect(view().scrollTop).toBe(650)

  await act(async () =>
    view().dispatchEvent(new WheelEvent('wheel', { bubbles: true })),
  )
  view().scrollTop = 100
  resized()
  expect(view().scrollTop).toBe(100)
  await leave()
  expect(disconnect).toHaveBeenCalled()
  vi.restoreAllMocks()
})
