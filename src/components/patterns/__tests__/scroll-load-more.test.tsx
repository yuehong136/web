import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { ScrollLoadMore } from '../scroll-load-more'

const { render, cleanup } = createReactHarness()
const observers: {
  notify: (isIntersecting: boolean) => void
  root: Element | null
  live: boolean
}[] = []
const load = vi.fn()

const show = (props: Partial<React.ComponentProps<typeof ScrollLoadMore>>) =>
  render(
    <div id="scroller" style={{ overflowY: 'auto' }}>
      <ul>
        <li>
          <button>Last row</button>
        </li>
      </ul>
      <ScrollLoadMore hasMore loading={false} onLoadMore={load} {...props} />
    </div>,
  )
const button = () =>
  [...document.querySelectorAll('button')].find(
    (item) => item.textContent !== 'Last row',
  )!

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      entry
      constructor(
        callback: IntersectionObserverCallback,
        options?: IntersectionObserverInit,
      ) {
        this.entry = {
          root: (options?.root ?? null) as Element | null,
          live: true,
          notify: (isIntersecting: boolean) =>
            callback(
              [{ isIntersecting } as IntersectionObserverEntry],
              this as unknown as IntersectionObserver,
            ),
        }
        observers.push(this.entry)
      }
      observe() {}
      disconnect() {
        this.entry.live = false
      }
    },
  )
  observers.length = 0
  load.mockReset()
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})

it('asks for the next page near the end of its own scroll area, once per page', async () => {
  await show({})
  expect(observers).toHaveLength(1)
  expect(observers[0].root?.id).toBe('scroller')
  observers[0].notify(false)
  expect(load).not.toHaveBeenCalled()
  observers[0].notify(true)
  expect(load).toHaveBeenCalledOnce()

  await show({ loading: true })
  expect(observers[0].live).toBe(false)
  expect(observers).toHaveLength(1)

  // Still in view after a short page: watching again asks for one more.
  await show({})
  observers[1].notify(true)
  expect(load).toHaveBeenCalledTimes(2)
})

it('waits for the reader after a failure', async () => {
  await show({ failed: true })
  expect(observers).toHaveLength(0)
  expect(document.querySelector('[role="alert"]')?.textContent).toBe(
    'Couldn’t load more',
  )
  await act(async () => button().click())
  expect(load).toHaveBeenCalledOnce()
})

it('keeps the focus on the button while loading and hands it on at the end', async () => {
  await show({})
  const pressed = button()
  pressed.focus()
  await act(async () => pressed.click())
  await show({ loading: true })
  expect(button()).toBe(pressed)
  expect(document.activeElement).toBe(pressed)
  await act(async () => pressed.click())
  expect(load).toHaveBeenCalledOnce()

  await show({ hasMore: false })
  expect(document.activeElement?.textContent).toBe('End of list')
})

it('leaves the focus alone when it is elsewhere, and adds nothing to a short list', async () => {
  await show({ hasMore: false })
  expect(document.getElementById('scroller')?.children).toHaveLength(1)
  await show({})
  const row = document.querySelector<HTMLButtonElement>('li button')!
  row.focus()
  await show({ hasMore: false })
  expect(document.activeElement).toBe(row)
})
