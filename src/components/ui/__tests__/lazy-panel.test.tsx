import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { lazyPanel } from '../lazy-panel'
import { createReactHarness } from './helpers/react-harness'

const Content = ({ name }: { name: string }) => <p>panel {name}</p>
const text = () => document.body.textContent

const view = createReactHarness()
beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true))
afterEach(async () => {
  await view.cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('draws a preloaded panel at once, without its placeholder', async () => {
  const load = vi.fn(async () => ({ default: Content }))
  const placeholder = vi.fn(() => null)
  const Placeholder = placeholder
  const Panel = lazyPanel(load, <Placeholder />)
  await Panel.preload()
  await Panel.preload()

  await view.render(<Panel name="a" />)

  expect(text()).toBe('panel a')
  expect(placeholder).not.toHaveBeenCalled()
  expect(load).toHaveBeenCalledOnce()
})

it('shows the placeholder while a panel nobody preloaded arrives', async () => {
  let arrive = (_module: { default: typeof Content }) => {}
  const Panel = lazyPanel(
    () => new Promise<{ default: typeof Content }>((r) => (arrive = r)),
    <p>wait</p>,
  )
  await view.render(<Panel name="a" />)
  expect(text()).toBe('wait')

  await act(async () => arrive({ default: Content }))
  await vi.waitFor(() => expect(text()).toBe('panel a'))
})

it('leaves a failed preload to the panel, which loads again and gives the focus back', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const load = vi
    .fn<() => Promise<{ default: typeof Content }>>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ default: Content })
  const Panel = lazyPanel(load)
  await expect(Panel.preload()).resolves.toBeUndefined()

  await view.render(
    <>
      <input />
      <Panel name="a" />
    </>,
  )
  const opener = document.querySelector('input')!
  const retry = await vi.waitFor(() => {
    const button = document.querySelector('button')
    expect(button).not.toBeNull()
    return button!
  })
  await act(async () => {
    opener.focus()
    retry.focus()
    retry.click()
  })

  await vi.waitFor(() => expect(text()).toBe('panel a'))
  expect(document.activeElement).toBe(opener)
  expect(load).toHaveBeenCalledTimes(3)
})
