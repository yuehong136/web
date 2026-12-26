import type { IHighlight } from 'react-pdf-highlighter'
import type { SourceRect } from '@/lib/knowledge/source-location'

export interface PageSize {
  width: number
  height: number
}

/** The part of a passage that stands together on one page. */
export interface PdfPassage {
  page: number
  /** The page's own size: a document can mix portrait and landscape pages. */
  size: PageSize
  bounds: SourceRect
  /** One area per line or paragraph. */
  rects: SourceRect[]
}

export interface PdfHighlight extends IHighlight {
  current: boolean
  /** Changes when the reader returns here, so that the mark pulses again. */
  visit: number
}

interface PdfPages {
  numPages: number
  getPage: (page: number) => Promise<{
    getViewport: (options: { scale: number }) => PageSize
  }>
}

/** Sizes of the pages a passage is on. Pages out of range are left out, and
 * so is one that cannot be read: the places on the others still count. */
export async function loadPageSizes(
  document: PdfPages,
  rects: readonly SourceRect[],
): Promise<Map<number, PageSize>> {
  const pages = [...new Set(rects.map((rect) => rect.page))].filter(
    (page) => page <= document.numPages,
  )
  const sizes = new Map<number, PageSize>()
  await Promise.allSettled(
    pages.map(async (page) => {
      const { width, height } = (await document.getPage(page)).getViewport({
        scale: 1,
      })
      sizes.set(page, { width, height })
    }),
  )
  return sizes
}

const union = (a: SourceRect, b: SourceRect): SourceRect => ({
  page: a.page,
  x1: Math.min(a.x1, b.x1),
  x2: Math.max(a.x2, b.x2),
  y1: Math.min(a.y1, b.y1),
  y2: Math.max(a.y2, b.y2),
})

const height = (rect: SourceRect) => rect.y2 - rect.y1

/** Two areas follow each other in one column, a line or a paragraph apart. */
const continues = (a: SourceRect, b: SourceRect) =>
  a.page === b.page &&
  Math.min(a.x2, b.x2) > Math.max(a.x1, b.x1) &&
  Math.max(a.y1, b.y1) - Math.min(a.y2, b.y2) <=
    Math.max(12, 1.5 * Math.min(height(a), height(b)))

/**
 * The parser reports one area per line. Those that stand together are one
 * place to go to; another column or page is the next.
 */
export function groupPassages(
  rects: readonly SourceRect[],
  sizes: ReadonlyMap<number, PageSize>,
): PdfPassage[] {
  const passages: PdfPassage[] = []
  for (const source of rects) {
    const size = sizes.get(source.page)
    if (!size) continue
    const rect = {
      page: source.page,
      x1: Math.max(0, source.x1),
      x2: Math.min(size.width, source.x2),
      y1: Math.max(0, source.y1),
      y2: Math.min(size.height, source.y2),
    }
    if (rect.x2 <= rect.x1 || rect.y2 <= rect.y1) continue
    const last = passages[passages.length - 1]
    const before = last?.rects[last.rects.length - 1]
    if (before && continues(before, rect)) {
      last.rects.push(rect)
      last.bounds = union(last.bounds, rect)
    } else {
      passages.push({ page: rect.page, size, bounds: rect, rects: [rect] })
    }
  }
  return passages
}

export function toHighlights(
  passages: readonly PdfPassage[],
  current: number,
  visit: number,
): PdfHighlight[] {
  return passages.map(({ page, size, bounds, rects }, index) => {
    const scaled = ({ x1, x2, y1, y2 }: SourceRect) => ({
      x1,
      x2,
      y1,
      y2,
      ...size,
    })
    return {
      id: String(index),
      comment: { text: '', emoji: '' },
      content: { text: '' },
      position: {
        pageNumber: page,
        boundingRect: scaled(bounds),
        rects: rects.map(scaled),
      },
      current: index === current,
      visit: index === current ? visit : 0,
    }
  })
}

/** CSS pixels per PDF point at 100%. */
const POINT = 96 / 72
/** Room left and right of a page that fills the reader. */
const GUTTER = 16

export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 4
const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4]

export const fitWidth = (readerWidth: number, pageWidth: number) =>
  Math.min(
    MAX_ZOOM,
    Math.max(MIN_ZOOM, (readerWidth - GUTTER) / (pageWidth * POINT)),
  )

/** The next step from any scale, such as one that fits the width. */
export const stepZoom = (scale: number, direction: 1 | -1) =>
  direction === 1
    ? (ZOOM_STEPS.find((step) => step > scale + 0.01) ?? MAX_ZOOM)
    : (ZOOM_STEPS.findLast((step) => step < scale - 0.01) ?? MIN_ZOOM)
