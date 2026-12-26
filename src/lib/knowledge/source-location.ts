import type { FileType } from './preview-resource'

/** An area of a page, in page units from its top left corner. */
export interface SourceRect {
  page: number
  x1: number
  x2: number
  y1: number
  y2: number
}

/** The passage a preview opens at. */
export interface SourceLocation {
  /** Names the chunk. A preview moves only when this changes. */
  key: string
  /** The passage, for the formats where only its text can lead back to it. */
  text: string
  /** Areas on PDF pages; empty when parsing kept no layout. */
  rects: SourceRect[]
  /** The slide of a presentation the passage was read from. */
  slide?: number
}

interface LocatedChunk {
  id: string | number
  content?: string
  positions?: unknown
}

/**
 * `[page, x1, x2, y1, y2]` of each area. Documents parsed without a layout
 * carry the chunk's number in all five places: a page that does not exist and
 * an area without a size. Those are no position.
 */
export function readSourceRects(positions: unknown): SourceRect[] {
  if (!Array.isArray(positions)) return []
  return positions.flatMap((position) => {
    if (!Array.isArray(position) || position.length < 5) return []
    const [page, x1, x2, y1, y2] = position.map(Number)
    return Number.isInteger(page) &&
      page > 0 &&
      [x1, x2, y1, y2].every(Number.isFinite) &&
      x2 > x1 &&
      y2 > y1
      ? [{ page, x1, x2, y1, y2 }]
      : []
  })
}

export function createSourceLocation(chunk: LocatedChunk): SourceLocation {
  const slide = Array.isArray(chunk.positions)
    ? Number(chunk.positions[0]?.[0])
    : NaN
  return {
    // A source without an id is told from the next one by what it holds.
    key: String(chunk.id) || JSON.stringify([chunk.content, chunk.positions]),
    text: chunk.content ?? '',
    rects: readSourceRects(chunk.positions),
    slide: Number.isInteger(slide) && slide > 0 ? slide : undefined,
  }
}

/** The page or slide to name for a chunk. Other formats have neither. */
export function getSourcePage(
  location: SourceLocation,
  fileType: FileType,
): number | undefined {
  if (fileType === 'pdf') return location.rects[0]?.page
  if (fileType === 'pptx') return location.slide
  return undefined
}
