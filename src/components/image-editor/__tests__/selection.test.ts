import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  drawSegment,
  encodeAlpha,
  exportMask,
  imagePoint,
  replay,
  type Stroke,
} from '../selection'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('selection coordinates and mask encoding', () => {
  it('maps a zoomed, scrolled rectangle to the original pixel grid', () => {
    const canvas = document.createElement('canvas')
    canvas.width = 4096
    canvas.height = 2048
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(-200, -100, 1200, 600),
    )
    expect(imagePoint({ clientX: 100, clientY: 350 }, canvas)).toEqual({
      x: 1024,
      y: 1536,
    })
  })

  it('inverts selection alpha, including antialiased edges, without copying RGB', () => {
    const pixels = new Uint8ClampedArray(
      [0, 127, 128, 255].flatMap((a) => [35, 98, 175, a]),
    )
    expect(encodeAlpha(pixels)).toBe(true)
    expect([...pixels]).toEqual([
      0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0,
    ])
    expect(encodeAlpha(new Uint8ClampedArray(4))).toBe(false)
  })

  it('replays taps, eraser and clear over an optional previous mask', () => {
    const canvas = document.createElement('canvas')
    const initial = document.createElement('img')
    const context = {
      globalCompositeOperation: '',
      arc: vi.fn(),
      fill: vi.fn(),
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      drawImage: vi.fn(),
      fillRect: vi.fn(),
    }
    vi.spyOn(canvas, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D,
    )
    const dot: Stroke = {
      tool: 'brush',
      diameter: 10,
      points: [{ x: 5, y: 15 }],
    }
    replay(canvas, initial, [dot])
    expect(context.drawImage).toHaveBeenCalledWith(initial, 0, 0)
    expect(context.arc).toHaveBeenCalledWith(5, 15, 5, 0, Math.PI * 2)
    expect(context.fill).toHaveBeenCalledOnce()
    expect(context.globalCompositeOperation).toBe('source-over')
    drawSegment(canvas, { ...dot, tool: 'erase' }, 0)
    expect(context.globalCompositeOperation).toBe('destination-out')
    replay(canvas, initial, [dot, 'clear'])
    expect(context.drawImage).toHaveBeenCalledOnce()
    expect(context.fill).toHaveBeenCalledTimes(2)
    expect(context.clearRect).toHaveBeenCalledTimes(2)
  })

  it('rejects empty, failed and oversized exports and lets the same selection be retried', async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 132
    const read = vi.fn(
      (_x: number, y: number, _width: number, height: number) => {
        const data = new Uint8ClampedArray(4 * height)
        if (y > 0) data[3] = 255
        return { data }
      },
    )
    const write = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      getImageData: read,
      putImageData: write,
    } as unknown as CanvasRenderingContext2D)
    const encode = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementationOnce((cb) => cb(null))
      .mockImplementationOnce((cb) =>
        cb(new Blob([new Uint8Array(4_000_000)], { type: 'image/png' })),
      )
      .mockImplementationOnce((cb) =>
        cb(new Blob([new Uint8Array(99)], { type: 'image/png' })),
      )
    await expect(exportMask(canvas)).rejects.toThrow()
    expect(read).toHaveBeenCalledWith(0, 128, 1, 4)
    expect(write).toHaveBeenCalledTimes(2)
    await expect(exportMask(canvas)).resolves.toBe('tooLarge')
    await expect(exportMask(canvas)).resolves.toMatchObject({
      name: 'mask.png',
      type: 'image/png',
      size: 99,
    })
    canvas.height = 128
    await expect(exportMask(canvas)).resolves.toBe('empty')
    expect(encode).toHaveBeenCalledTimes(3)
  })
})
