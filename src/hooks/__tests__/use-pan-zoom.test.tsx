import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { usePanZoom } from '../use-pan-zoom'

const SIZE = { width: 2000, height: 1000 }
const takeover = vi.fn()
const contentKey = vi.fn()
const contentDown = vi.fn()

function Harness({ drag = false, subject = 'a', loading = false }) {
  const { viewport, content, scale, fitted, zoomIn } = usePanZoom({
    size: loading ? undefined : SIZE,
    drag,
    subject,
    onTakeover: takeover,
  })
  return (
    <div>
      <div ref={viewport} data-testid="viewport">
        <div ref={content} data-testid="content">
          <canvas
            tabIndex={0}
            onPointerDown={contentDown}
            onKeyDown={(event) => contentKey(event.key)}
          />
        </div>
      </div>
      <button type="button" onClick={zoomIn}>
        {scale}
      </button>
      <input />
      <output>{String(fitted)}</output>
    </div>
  )
}

let root: Root, host: HTMLDivElement
const find = (selector: string) => host.querySelector<HTMLElement>(selector)!
const viewport = () => find('[data-testid=viewport]')
const canvas = () => find('canvas')
const scale = () => Number(find('button').textContent)
const offset = () =>
  find('[data-testid=content]')
    .style.transform.match(/-50% [+-] [\d.]+(?=px)/g)!
    .map((part) => Number(part.slice(4).replaceAll(' ', '')))
const fire = (target: Element | Window, event: Event) =>
  act(async () => target.dispatchEvent(event))
const pointer = (
  type: string,
  x: number,
  y: number,
  init: PointerEventInit = {},
) =>
  fire(
    canvas(),
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      button: 0,
      ...init,
    }),
  )
const key = async (
  type: 'keydown' | 'keyup',
  name: string,
  target: Element,
) => {
  const event = new KeyboardEvent(type, {
    key: name,
    bubbles: true,
    cancelable: true,
  })
  await fire(target, event)
  return event
}
const render = (props: Parameters<typeof Harness>[0] = {}) =>
  act(async () => root.render(<Harness {...props} />))

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  // A viewport of 1000 × 800 at the origin; its centre is 500, 400.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 1000, 800),
  )
  HTMLElement.prototype.setPointerCapture = vi.fn()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  vi.clearAllMocks()
  await render()
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture')
})

it('zooms around the pointer without scrolling the page', async () => {
  expect(scale()).toBe(0.5)
  const wheel = new WheelEvent('wheel', {
    bubbles: true,
    cancelable: true,
    deltaY: -200,
    clientX: 750,
    clientY: 400,
  })
  await fire(canvas(), wheel)
  expect(wheel.defaultPrevented).toBe(true)
  const zoomed = 0.5 * Math.exp(0.4)
  expect(scale()).toBeCloseTo(zoomed, 3)
  expect(offset()[0]).toBeCloseTo(250 - (250 * zoomed) / 0.5, 3)
  // Another subject starts whole again; a rerender alone changes nothing.
  await render()
  expect(scale()).toBeCloseTo(zoomed, 3)
  await render({ subject: 'b' })
  expect(scale()).toBe(0.5)
})

it('answers + - 0 inside the viewport, but not while typing', async () => {
  await key('keydown', '+', canvas())
  expect(scale()).toBe(0.75)
  await key('keydown', '-', canvas())
  expect(scale()).toBe(0.5)
  await key('keydown', '+', find('input'))
  expect(scale()).toBe(0.5)
  await key('keydown', '=', canvas())
  await key('keydown', '0', canvas())
  expect(find('output').textContent).toBe('true')
})

it('leaves the pointer and Space alone while there is no picture', async () => {
  await render({ drag: true })
  await key('keydown', '+', canvas())
  expect(scale()).toBe(0.75)
  await render({ drag: true, loading: true })
  // A button to load it again would sit here.
  await pointer('pointerdown', 500, 400)
  expect(contentDown).toHaveBeenCalledOnce()
  const pressed = await key('keydown', ' ', canvas())
  expect(pressed.defaultPrevented).toBe(false)
  await key('keyup', ' ', canvas())
  expect(contentKey).toHaveBeenLastCalledWith(' ')

  // The next candidate, of the same size, opens at the same place.
  await render({ drag: true })
  expect(scale()).toBe(0.75)
  await render({ drag: true, loading: true })
  await render({ drag: true, subject: 'b' })
  expect(scale()).toBe(0.5)
})

it('leaves a plain drag to the content and pans only while Space is held', async () => {
  await act(async () => find('button').click())
  await act(async () => find('button').click())
  await pointer('pointerdown', 500, 400)
  await pointer('pointermove', 400, 400)
  await pointer('pointerup', 400, 400)
  expect(contentDown).toHaveBeenCalledOnce()
  expect(offset()).toEqual([0, 0])

  await key('keydown', ' ', canvas())
  await pointer('pointerdown', 500, 400)
  await pointer('pointermove', 420, 380)
  await pointer('pointerup', 420, 380)
  const released = await key('keyup', ' ', canvas())
  expect(contentDown).toHaveBeenCalledOnce()
  expect(offset()).toEqual([-80, -20])
  expect(released.defaultPrevented).toBe(true)
  expect(contentKey).not.toHaveBeenCalled()
})

it('hands Space to the content on release when nothing was panned', async () => {
  const pressed = await key('keydown', ' ', canvas())
  expect(pressed.defaultPrevented).toBe(true)
  expect(contentKey).not.toHaveBeenCalled()
  await key('keyup', ' ', canvas())
  expect(contentKey).toHaveBeenCalledExactlyOnceWith(' ')
  // Space in a text field stays a space.
  const typed = await key('keydown', ' ', find('input'))
  expect(typed.defaultPrevented).toBe(false)
  expect(viewport().hasAttribute('data-hold')).toBe(false)
})

it('takes over from the content when a second finger arrives', async () => {
  const touch = (type: string, id: number, x: number) =>
    pointer(type, x, 400, { pointerType: 'touch', pointerId: id })
  await touch('pointerdown', 1, 450)
  await touch('pointermove', 1, 460)
  expect(takeover).not.toHaveBeenCalled()
  expect(scale()).toBe(0.5)
  await touch('pointerdown', 2, 560)
  expect(takeover).toHaveBeenCalledOnce()
  expect(contentDown).toHaveBeenCalledOnce()
  await touch('pointermove', 1, 410)
  await touch('pointermove', 2, 610)
  expect(scale()).toBe(1)
  expect(offset()[0]).toBeCloseTo(-10, 6)
  await touch('pointerup', 2, 610)
  // The finger that stays goes on panning from where it is.
  await touch('pointermove', 1, 440)
  expect(scale()).toBe(1)
  expect(offset()[0]).toBeCloseTo(20, 6)
})

it('pans with a plain drag and zooms on a double-click in drag mode', async () => {
  await render({ drag: true })
  await fire(
    canvas(),
    new MouseEvent('dblclick', { bubbles: true, clientX: 500, clientY: 400 }),
  )
  expect(scale()).toBe(1)
  await pointer('pointerdown', 500, 400)
  await pointer('pointermove', 440, 400)
  await pointer('pointerup', 440, 400)
  expect(offset()[0]).toBe(-60)
  expect(contentDown).not.toHaveBeenCalled()
  await key('keydown', 'ArrowLeft', canvas())
  expect(offset()[0]).toBeCloseTo(-60 + 1000 / 6, 3)
  await fire(
    canvas(),
    new MouseEvent('dblclick', { bubbles: true, clientX: 500, clientY: 400 }),
  )
  expect(scale()).toBe(0.5)
})
