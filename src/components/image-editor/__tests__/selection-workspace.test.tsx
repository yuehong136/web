import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as selection from '../selection'
import { SelectionWorkspace } from '../selection-workspace'

vi.mock('../selection', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../selection')>()),
  drawSegment: vi.fn(),
  replay: vi.fn(),
}))

let root: Root, host: HTMLDivElement
const canvas = () => host.querySelector('canvas')!
const undo = () => host.querySelector<HTMLButtonElement>('[aria-label="撤销"]')!
const fire = (target: Element, event: Event) =>
  act(async () => target.dispatchEvent(event))
const touch = (type: string, id: number, x: number) =>
  fire(
    canvas(),
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: 200,
      pointerId: id,
      pointerType: 'touch',
      isPrimary: id === 1,
      button: 0,
    }),
  )
const space = (type: 'keydown' | 'keyup') =>
  fire(
    canvas(),
    new KeyboardEvent(type, { key: ' ', bubbles: true, cancelable: true }),
  )

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(832)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(432)
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(
    1600,
  )
  vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(
    800,
  )
  HTMLElement.prototype.setPointerCapture = vi.fn()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root.render(
      <SelectionWorkspace
        baseUrl="blob:base"
        maskUrl={null}
        onConfirm={vi.fn()}
        onClose={vi.fn()}
        saving={false}
        setSaving={vi.fn()}
      />,
    ),
  )
  await fire(host.querySelector('img')!, new Event('load'))
  vi.clearAllMocks()
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture')
})

it('still dabs with Space at the keyboard cursor', async () => {
  await space('keydown')
  expect(undo().disabled).toBe(true)
  await space('keyup')
  expect(selection.drawSegment).toHaveBeenCalledExactlyOnceWith(
    canvas(),
    expect.objectContaining({ tool: 'brush', points: [{ x: 800, y: 400 }] }),
    0,
  )
  expect(undo().disabled).toBe(false)
})

it('drops the stroke a second finger turns into a pinch', async () => {
  await touch('pointerdown', 1, 300)
  await touch('pointermove', 1, 320)
  expect(selection.drawSegment).toHaveBeenCalledTimes(2)
  await touch('pointerdown', 2, 420)
  // The canvas is repainted from the history, which holds no stroke.
  expect(selection.replay).toHaveBeenCalledExactlyOnceWith(canvas(), null, [])
  await touch('pointermove', 1, 270)
  await touch('pointermove', 2, 470)
  await touch('pointerup', 1, 270)
  await touch('pointerup', 2, 470)
  expect(selection.drawSegment).toHaveBeenCalledTimes(2)
  expect(undo().disabled).toBe(true)
  // 800 × 400 fits 1600 × 800 at 50 %; the fingers are twice as far apart.
  expect(host.querySelector('[aria-label="适应窗口"]')?.textContent).toBe(
    '100%',
  )
})
