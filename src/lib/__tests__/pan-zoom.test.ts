import { describe, expect, it } from 'vitest'
import {
  dragView,
  fitView,
  isFitted,
  panBy,
  reveal,
  scaleRange,
  settle,
  toggleScale,
  wheelFactor,
  zoomTo,
  zoomToward,
  type Frame,
  type Point,
  type View,
} from '../pan-zoom'

const frame: Frame = {
  content: { width: 2000, height: 1000 },
  viewport: { width: 1000, height: 800 },
}

/** The picture pixel under a point of the viewport, as pointer handlers see it. */
const pixelAt = (view: View, point: Point, { content }: Frame = frame) => ({
  x: (point.x - view.x) / view.scale + content.width / 2,
  y: (point.y - view.y) / view.scale + content.height / 2,
})

describe('fit and limits', () => {
  it('shows the whole picture first and never less than that', () => {
    expect(fitView(frame)).toEqual({ x: 0, y: 0, scale: 0.5 })
    expect(zoomTo(fitView(frame), 0.1, { x: 90, y: 40 }, frame)).toEqual(
      fitView(frame),
    )
    expect(isFitted(fitView(frame), frame)).toBe(true)
  })

  it('enlarges a small picture to fit and still lets it grow four times', () => {
    const small = { ...frame, content: { width: 40, height: 20 } }
    expect(scaleRange(small)).toEqual({ min: 25, max: 100 })
    expect(scaleRange(frame).max).toBe(8)
  })

  it('keeps the edges out of the viewport and centres what is smaller', () => {
    expect(settle({ x: 900, y: 300, scale: 0.6 }, frame)).toEqual({
      x: 100,
      y: 0,
      scale: 0.6,
    })
    expect(panBy({ x: 0, y: 0, scale: 1 }, -700, 60, frame)).toEqual({
      x: -500,
      y: 60,
      scale: 1,
    })
  })
})

describe('zooming around a point', () => {
  const pointer = { x: 120, y: -60 }

  it('leaves the pixel under the pointer where it is', () => {
    const start = settle({ x: 40, y: 30, scale: 1.5 }, frame)
    const closer = zoomTo(start, 4, pointer, frame)
    const before = pixelAt(start, pointer)
    const after = pixelAt(closer, pointer)
    expect(closer.scale).toBe(4)
    expect(after.x).toBeCloseTo(before.x, 6)
    expect(after.y).toBeCloseTo(before.y, 6)
  })

  it('reaches the pointer in steps although the first ones stay centred', () => {
    const tall = { ...frame, content: { width: 500, height: 1000 } }
    const corner = { x: 150, y: 200 }
    const target = pixelAt(fitView(tall), corner, tall)
    let aim = fitView(tall)
    for (let step = 0; step < 6; step++)
      aim = zoomToward(aim, aim.scale * 1.4, corner, corner, tall)
    const shown = pixelAt(settle(aim, tall), corner, tall)
    expect(shown.x).toBeCloseTo(target.x, 6)
    expect(shown.y).toBeCloseTo(target.y, 6)
  })

  it('goes to actual pixels on a double-click and back to the whole picture', () => {
    expect(toggleScale(fitView(frame), frame)).toBe(1)
    expect(toggleScale({ x: 0, y: 0, scale: 1 }, frame)).toBe(0.5)
    // Actual pixels would hardly differ here, so it looks twice as close.
    const same = { ...frame, content: { width: 1000, height: 700 } }
    expect(toggleScale(fitView(same), same)).toBe(2)
  })

  it('turns wheel lines, pixels and trackpad pinches into bounded factors', () => {
    const event = { deltaY: -100, deltaMode: 0, ctrlKey: false }
    expect(wheelFactor(event)).toBeCloseTo(Math.exp(0.2))
    expect(wheelFactor({ ...event, deltaY: -3, deltaMode: 1 })).toBeGreaterThan(
      1,
    )
    expect(wheelFactor({ ...event, deltaY: 5, ctrlKey: true })).toBeLessThan(1)
    expect(wheelFactor({ ...event, deltaY: -9999 })).toBeCloseTo(Math.exp(0.4))
  })
})

describe('gestures', () => {
  const start = { x: 0, y: 0, scale: 1 }

  it('moves with one pointer and returns with it from beyond the edge', () => {
    const at = (x: number) =>
      dragView(start, [{ x: 0, y: 0 }], [{ x, y: 0 }], frame)
    expect(at(80).x).toBe(80)
    expect(at(900).x).toBe(500)
    expect(at(120).x).toBe(120)
  })

  it('zooms and moves with two, keeping the picture under the fingers', () => {
    const from = [
      { x: -50, y: 0 },
      { x: 50, y: 0 },
    ]
    const to = [
      { x: -80, y: 20 },
      { x: 120, y: 20 },
    ]
    const view = dragView(start, from, to, frame)
    expect(view.scale).toBe(2)
    for (const finger of [0, 1]) {
      const pixel = pixelAt(start, from[finger])
      expect(pixelAt(view, to[finger]).x).toBeCloseTo(pixel.x, 6)
      expect(pixelAt(view, to[finger]).y).toBeCloseTo(pixel.y, 6)
    }
  })

  it('brings a point into sight, and moves nothing for one that is', () => {
    const near = { x: 1000, y: 500 }
    expect(reveal(start, near, frame, 20)).toEqual(start)
    const view = reveal(start, { x: 1900, y: 500 }, frame, 20)
    expect(pixelAt(view, { x: 480, y: 0 }).x).toBeCloseTo(1900, 6)
  })
})
