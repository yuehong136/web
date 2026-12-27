import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { whenSettled } from '@/lib/idle'
import { preloadRoute } from '@/lib/route-data'
import { RoutePreloader } from '../route-preloader'

vi.mock('@/lib/route-data', () => ({
  preloadRoute: vi.fn(() => Promise.resolve()),
}))

const preload = vi.mocked(preloadRoute)
let root: Root
let host: HTMLDivElement

const href = (path: string) => new URL(path, window.location.href).href
const link = (selector: string) =>
  host.querySelector<HTMLAnchorElement>(selector)!
const fire = (target: Element, type: string) =>
  target.dispatchEvent(new Event(type, { bubbles: true }))
/** Warm-ups a visitor asked for; the idle pass over the navigation has no data. */
const intended = () =>
  preload.mock.calls.filter(([, options]) => options?.data).map(([to]) => to)

async function render() {
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/home']}>
        <RoutePreloader />
        <aside data-primary-navigation>
          <a href="/knowledge" id="knowledge">
            <span id="label">Knowledge</span>
          </a>
          <a href="/agents" id="agents">
            Agents
          </a>
          <a href="/knowledge?tab=mine" id="same-page">
            Mine
          </a>
        </aside>
        <nav aria-label="Knowledge base">
          <a href="/knowledge/kb-1/graph" id="graph">
            Graph
          </a>
        </nav>
        <a href="/search" id="search">
          Search
        </a>
        <a href="https://example.com/docs" id="external">
          Docs
        </a>
        <a href="/files/report.pdf" download id="download">
          Report
        </a>
        <a
          href="/agents"
          target="_blank"
          rel="noopener noreferrer"
          id="new-tab"
        >
          Agents in a new tab
        </a>
      </MemoryRouter>,
    ),
  )
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('requestIdleCallback', undefined)
  vi.useFakeTimers()
  preload.mockClear()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('warms a link with its data once the pointer has rested on it', async () => {
  await render()

  fire(link('#label'), 'mouseover')
  vi.advanceTimersByTime(99)
  expect(preload).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)

  expect(preload).toHaveBeenCalledExactlyOnceWith(href('/knowledge'), {
    data: true,
  })
  expect(intended()).toEqual([href('/knowledge')])
})

it('does nothing for a pointer that only passes over a link', async () => {
  await render()

  fire(link('#knowledge'), 'mouseover')
  vi.advanceTimersByTime(60)
  fire(link('#knowledge'), 'mouseout')
  vi.advanceTimersByTime(150)

  expect(intended()).toEqual([])
})

it('treats keyboard focus and touch as intent too', async () => {
  await render()

  fire(link('#agents'), 'focusin')
  vi.advanceTimersByTime(100)
  expect(preload).toHaveBeenLastCalledWith(href('/agents'), { data: true })

  // A touch is followed by the click, so it does not wait.
  fire(link('#search'), 'touchstart')
  expect(preload).toHaveBeenLastCalledWith(href('/search'), { data: true })
})

it('does not warm the same link again while it is still warm', async () => {
  await render()

  for (let pass = 0; pass < 3; pass += 1) {
    fire(link('#knowledge'), 'mouseover')
    vi.advanceTimersByTime(100)
    fire(link('#knowledge'), 'mouseout')
  }
  expect(intended()).toHaveLength(1)

  vi.advanceTimersByTime(30_000)
  fire(link('#knowledge'), 'mouseover')
  vi.advanceTimersByTime(100)

  expect(intended()).toHaveLength(2)
})

it('leaves other sites, downloads and new-tab links alone', async () => {
  await render()

  for (const id of ['#external', '#download', '#new-tab']) {
    fire(link(id), 'mouseover')
    fire(link(id), 'touchstart')
    vi.advanceTimersByTime(100)
  }

  expect(intended()).toEqual([])
})

it('fetches the code of the main sections once the page has settled, one at a time and without data', async () => {
  await render()
  const pageWarmUp = vi.fn()
  whenSettled(pageWarmUp)

  // Not while the page may still be loading its own code and data.
  await act(async () => {
    await vi.advanceTimersByTimeAsync(900)
  })
  expect(preload).not.toHaveBeenCalled()

  // A quiet second, then an idle moment for the page's own warm-up.
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300)
  })
  expect(pageWarmUp).toHaveBeenCalledOnce()
  expect(preload).not.toHaveBeenCalled()

  // The next one brings the first section.
  await act(async () => {
    await vi.advanceTimersByTimeAsync(200)
  })
  expect(preload.mock.calls).toEqual([[href('/knowledge')]])

  // The second waits for the first to arrive and for another idle moment.
  await act(async () => {
    await vi.advanceTimersByTimeAsync(200)
  })
  // One call per section. Tabs inside a section and other links can lead to
  // heavy pages, so they wait for intent.
  expect(preload.mock.calls).toEqual([[href('/knowledge')], [href('/agents')]])
})

it('stops warming sections up when it unmounts', async () => {
  await render()
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1400)
  })
  expect(preload).toHaveBeenCalledTimes(1)

  await act(async () => root.unmount())
  await vi.advanceTimersByTimeAsync(2000)

  expect(preload).toHaveBeenCalledTimes(1)
  root = createRoot(host)
})

it('fetches nothing ahead of time when the visitor saves data', async () => {
  vi.stubGlobal('navigator', {
    ...navigator,
    connection: { saveData: true },
  })
  await render()

  fire(link('#knowledge'), 'mouseover')
  fire(link('#search'), 'touchstart')
  await act(async () => {
    vi.advanceTimersByTime(500)
  })

  expect(preload).not.toHaveBeenCalled()
})
