import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { CutEdges, CutScrubber } from '../cut-scrubber'
import { withHandles } from '../cut-windows'
import { createScreen, type Span } from '../screening-model'

it('inspects both cut boundaries and local handles without changing an annotation', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const store = createScreen(222)
  const { seek, mark, preview } = store.getState()
  const span = { start: 78, end: 84 }
  seek(8)
  mark('in')
  seek(12)
  mark('out')
  const show = (focus: Span) =>
    act(async () =>
      root.render(
        <>
          <CutScrubber span={withHandles(focus, 222)} store={store} />
          <CutEdges span={focus} store={store} />
        </>,
      ),
    )
  const buttons = () => Array.from(host.querySelectorAll('button'))
  const edges = () =>
    buttons().map((b) => Number(b.querySelector('code')!.textContent))
  try {
    await show(span)
    expect(edges()).toEqual([77, 78, 83, 84])
    const slider = host.querySelector('input')!
    expect([slider.min, slider.max]).toEqual(['66', '95'])
    await act(async () => preview(withHandles(span, 222)))
    await act(async () => buttons()[2].click())
    expect(store.getState()).toMatchObject({
      frame: 83,
      spot: null,
      playing: false,
    })
    expect(buttons()[2].getAttribute('aria-current')).toBe('true')
    expect(slider.value).toBe('83')
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(slider, 81)
      slider.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(store.getState().frame).toBe(81)
    expect(slider.getAttribute('aria-valuetext')).toBe('00:00:03:09')
    for (const [key, target] of [
      ['Home', 66],
      ['End', 95],
    ] as const) {
      await act(async () => {
        slider.dispatchEvent(
          new KeyboardEvent('keydown', { bubbles: true, key }),
        )
      })
      expect(store.getState()).toMatchObject({
        frame: target,
        range: { start: 8, end: 13 },
      })
    }
    await show({ start: 0, end: 1 })
    expect(edges()).toEqual([0, 1])
    await show({ start: 221, end: 222 })
    expect(edges()).toEqual([220, 221])
    await act(async () => slider.click())
    expect(store.getState().frame).toBe(209)
    await show({ start: 0, end: 222 })
    expect(edges()).toEqual([0, 221])
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
