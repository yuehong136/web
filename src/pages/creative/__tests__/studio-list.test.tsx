import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, it, expect, vi } from 'vitest'
import { StudioList } from '../studio-list'

let host: HTMLDivElement
let root: Root
let saved: PropertyDescriptor | undefined
const positions = vi.fn()
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  saved = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTo')
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
    configurable: true,
    value: positions,
  })
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  if (saved) Object.defineProperty(HTMLElement.prototype, 'scrollTo', saved)
  else Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo')
  positions.mockClear()
  vi.unstubAllGlobals()
})
const pick = vi.fn()
function render(active = 0, count = 1920) {
  return act(async () =>
    root.render(
      <StudioList
        className="test"
        label="Scenes"
        count={count}
        active={active}
        estimate={64}
        rowKey={String}
        navigate
      >
        {(i) => <button onClick={() => pick(i)}>Scene {i}</button>}
      </StudioList>,
    ),
  )
}
it('restores a deep position on initial mount without mounting thousands of buttons', async () => {
  await render(1919)
  expect(host.querySelectorAll('button').length).toBeLessThan(24)
  expect(
    host.querySelector('[role=listitem]')?.getAttribute('aria-setsize'),
  ).toBe('1920')
  expect(positions.mock.calls.some(([to]) => to.top > 100000)).toBe(true)
})
it('moves the keyboard cursor without triggering actions or following playback until focus leaves', async () => {
  await render(1, 5)
  const row = (i: number) => host.querySelectorAll('button')[i]
  const press = async (key: string) => {
    await act(async () => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, key, cancelable: true }),
      )
    })
  }
  row(0).focus()
  await press('ArrowDown')
  expect(document.activeElement).toBe(row(1))
  await press('End')
  expect(document.activeElement).toBe(row(4))
  await press('ArrowUp')
  expect(document.activeElement).toBe(row(3))
  await press('Home')
  expect(document.activeElement).toBe(row(0))
  positions.mockClear()
  await render(4, 5)
  expect(positions).not.toHaveBeenCalled()
  expect(pick).not.toHaveBeenCalled()
  await act(async () => row(0).click())
  expect(pick).toHaveBeenCalledWith(0)
})
