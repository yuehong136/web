import { describe, expect, it, vi } from 'vitest'
import {
  MAX_ZOOM,
  MIN_ZOOM,
  fitWidth,
  groupPassages,
  loadPageSizes,
  stepZoom,
  toHighlights,
} from '../pdf-highlights'

const PORTRAIT = { width: 595, height: 842 }
const LANDSCAPE = { width: 842, height: 595 }

const pages = (...sizes: { width: number; height: number }[]) => ({
  numPages: sizes.length,
  getPage: vi.fn(async (page: number) => ({
    getViewport: () => sizes[page - 1],
  })),
})
const rect = (
  page: number,
  x1: number,
  x2: number,
  y1: number,
  y2: number,
) => ({
  page,
  x1,
  x2,
  y1,
  y2,
})

describe('PDF highlights', () => {
  it('measures every area by the page it is on', async () => {
    const document = pages(PORTRAIT, LANDSCAPE)
    const rects = [
      rect(1, 60, 500, 100, 115),
      rect(1, 60, 500, 118, 133),
      rect(2, 60, 800, 100, 115),
      rect(9, 60, 500, 100, 115),
    ]
    const sizes = await loadPageSizes(document, rects)
    expect(document.getPage.mock.calls).toEqual([[1], [2]])

    const highlights = toHighlights(groupPassages(rects, sizes), 1, 4)
    expect(
      highlights.map(({ position }) => [
        position.pageNumber,
        position.boundingRect.width,
        position.boundingRect.height,
      ]),
    ).toEqual([
      [1, 595, 842],
      [2, 842, 595],
    ])
    expect(highlights[0].position.rects).toHaveLength(2)
    expect(highlights[0].position.boundingRect).toMatchObject({
      x1: 60,
      x2: 500,
      y1: 100,
      y2: 133,
    })
    expect(highlights.map(({ current }) => current)).toEqual([false, true])
  })

  it('keeps the places on the pages that can be read', async () => {
    const document = pages(PORTRAIT, PORTRAIT)
    document.getPage.mockRejectedValueOnce(new Error('Damaged page'))
    const sizes = await loadPageSizes(document, [
      rect(1, 60, 500, 100, 115),
      rect(2, 60, 500, 100, 115),
    ])
    expect([...sizes.keys()]).toEqual([2])
  })

  it('makes another column or a distant paragraph its own place', () => {
    const sizes = new Map([[1, PORTRAIT]])
    expect(
      groupPassages(
        [
          rect(1, 60, 280, 700, 715),
          rect(1, 60, 280, 718, 733),
          rect(1, 310, 530, 80, 95),
          rect(1, 310, 530, 98, 113),
          rect(1, 310, 530, 500, 515),
        ],
        sizes,
      ).map(({ rects }) => rects.length),
    ).toEqual([2, 2, 1])
  })

  it('cuts areas to the page and drops those outside it', () => {
    const passages = groupPassages(
      [rect(1, -5, 700, 830, 900), rect(1, 600, 700, 10, 20)],
      new Map([[1, PORTRAIT]]),
    )
    expect(passages).toHaveLength(1)
    expect(passages[0].bounds).toEqual(rect(1, 0, 595, 830, 842))
  })

  it('fits a page to the reader and steps on from any scale', () => {
    expect(fitWidth(1016, 750)).toBeCloseTo(1)
    expect(fitWidth(40, 750)).toBe(MIN_ZOOM)
    expect(fitWidth(9000, 750)).toBe(MAX_ZOOM)
    expect(stepZoom(0.45, 1)).toBe(0.5)
    expect(stepZoom(0.45, -1)).toBe(0.25)
    expect(stepZoom(0.5, 1)).toBe(0.75)
    expect(stepZoom(MAX_ZOOM, 1)).toBe(MAX_ZOOM)
    expect(stepZoom(MIN_ZOOM, -1)).toBe(MIN_ZOOM)
  })
})
