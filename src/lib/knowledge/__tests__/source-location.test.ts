import { describe, expect, it } from 'vitest'
import {
  createSourceLocation,
  getSourcePage,
  readSourceRects,
} from '../source-location'

describe('readSourceRects', () => {
  it('reads page, left, right, top and bottom', () => {
    expect(readSourceRects([[3, 63, 526, 199, 214]])).toEqual([
      { page: 3, x1: 63, x2: 526, y1: 199, y2: 214 },
    ])
  })

  it('keeps only areas that a page can show', () => {
    expect(
      readSourceRects([
        // Documents without a layout carry the chunk's number everywhere.
        [8, 7, 7, 7, 7],
        [0, 10, 20, 10, 20],
        [1.5, 10, 20, 10, 20],
        [1, 20, 10, 10, 20],
        [1, 10, 20, 10],
        [1, 10, 20, 10, 'x'],
        null,
        [2, 10, 20, 10, 20],
      ]),
    ).toEqual([{ page: 2, x1: 10, x2: 20, y1: 10, y2: 20 }])
    expect(readSourceRects(undefined)).toEqual([])
    expect(readSourceRects('[[1,1,2,1,2]]')).toEqual([])
  })
})

describe('createSourceLocation', () => {
  it('tells two passages apart that came without an id', () => {
    const [first, second, again] = ['a', 'b', 'a'].map(
      (content) => createSourceLocation({ id: '', content }).key,
    )
    expect(first).not.toBe(second)
    expect(first).toBe(again)
  })
})

describe('getSourcePage', () => {
  const locate = (positions: unknown) =>
    createSourceLocation({ id: 'c', content: 'text', positions })

  it('names a page only where the format has one', () => {
    const pdf = locate([[3, 63, 526, 199, 214]])
    expect(getSourcePage(pdf, 'pdf')).toBe(3)
    expect(getSourcePage(pdf, 'docx')).toBeUndefined()
    // The number of a chunk is not the number of a page.
    const plain = locate([[8, 7, 7, 7, 7]])
    expect(getSourcePage(plain, 'pdf')).toBeUndefined()
    expect(getSourcePage(plain, 'md')).toBeUndefined()
  })

  it('names the slide of a presentation', () => {
    const location = locate([[4, 0, 0, 0, 0]])
    expect(getSourcePage(location, 'pptx')).toBe(4)
    expect(location.rects).toEqual([])
  })
})
