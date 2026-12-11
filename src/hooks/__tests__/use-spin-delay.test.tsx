import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useSpinDelay } from '../use-spin-delay'

let root: Root
let host: HTMLDivElement

function Probe({ loading }: { loading: boolean }) {
  const shown = useSpinDelay(loading, { delay: 180, minDuration: 320 })
  return shown ? <output>shown</output> : null
}
const shown = () => host.textContent === 'shown'

const render = (loading: boolean) =>
  act(async () => root.render(<Probe loading={loading} />))
const advance = (ms: number) =>
  act(async () => {
    vi.advanceTimersByTime(ms)
  })

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  host = document.createElement('div')
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('shows nothing for work that ends within the delay', async () => {
  await render(true)
  await advance(150)
  expect(shown()).toBe(false)

  await render(false)
  await advance(1000)

  expect(shown()).toBe(false)
})

it('appears after the delay and stays for the minimum once shown', async () => {
  await render(true)
  await advance(180)
  expect(shown()).toBe(true)

  // The work ends right after the indicator appeared: no flicker.
  await render(false)
  await advance(100)
  expect(shown()).toBe(true)

  await advance(220)
  expect(shown()).toBe(false)
})

it('stays while the work outlasts the minimum, then leaves with it', async () => {
  await render(true)
  await advance(180 + 320 + 500)
  expect(shown()).toBe(true)

  await render(false)
  await advance(0)

  expect(shown()).toBe(false)
})

it('starts over for the next piece of work', async () => {
  await render(true)
  await advance(180 + 320)
  await render(false)
  await advance(0)
  expect(shown()).toBe(false)

  await render(true)
  await advance(100)
  expect(shown()).toBe(false)
  await advance(80)

  expect(shown()).toBe(true)
})
