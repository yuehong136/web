import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { useWorkbenchViewport } from '../use-workbench-viewport'

/** Reading `height` stands for the layout a browser does at that point. */
function installVisualViewport(initial: number) {
  const viewport = Object.assign(new EventTarget(), { scale: 1 })
  const read = vi.fn(() => initial)
  Object.defineProperty(viewport, 'height', { get: read })
  vi.stubGlobal('visualViewport', viewport)
  return { read, viewport }
}
const Shell = ({ page = '' }) => `${page}${useWorkbenchViewport().height}`
const text = () => document.body.textContent

const view = createReactHarness()
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('innerHeight', 900)
})
afterEach(async () => {
  await view.cleanup()
  vi.unstubAllGlobals()
})

it('measures the height once, then only when the viewport resizes', async () => {
  const { read, viewport } = installVisualViewport(800)
  await view.render(<Shell page="a" />)
  await view.render(<Shell page="b" />)
  await view.render(<Shell page="c" />)
  expect(text()).toBe('c800')
  expect(read).toHaveBeenCalledOnce()

  // The on-screen keyboard opens.
  read.mockReturnValue(420)
  await act(async () => void viewport.dispatchEvent(new Event('resize')))
  expect(text()).toBe('c420')
})

it('measures again for a shell that mounts later', async () => {
  const { read } = installVisualViewport(800)
  await view.render(<Shell />)
  await view.cleanup()

  read.mockReturnValue(600)
  await view.render(<Shell />)
  expect(text()).toBe('600')
})
