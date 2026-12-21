import { expect, it } from 'vitest'
import {
  draftDifference,
  frameChanges,
  markDifferences,
} from '../board-difference'
import { createScreen, notePayload } from '../screening-model'

it('marks exact decoded differences, including a one-level change in the last column and alpha only', () => {
  const before = new Uint32Array(12).fill(0xff998877)
  const after = before.slice()
  after[3] = 0xff998876
  after[10] = 0xfe998877
  const original = after.slice()
  const result = markDifferences(before, after, 4, 3)
  expect(result).toEqual({
    count: 2,
    bounds: { x: 2, y: 0, width: 2, height: 3 },
  })
  expect([...before]).toEqual([
    0, 0, 0, 0xffffffff, 0, 0, 0, 0, 0, 0, 0xffffffff, 0,
  ])
  expect(after).toEqual(original)
})

it('never mistakes a single edge pixel or a full-frame change for identical artwork', () => {
  const a = new Uint32Array(6).fill(77)
  expect(markDifferences(a.slice(), a, 2, 3)).toEqual({
    count: 0,
    bounds: null,
  })
  const last = a.slice()
  last[5]++
  expect(markDifferences(last, a, 2, 3)).toEqual({
    count: 1,
    bounds: { x: 1, y: 2, width: 1, height: 1 },
  })
  expect(markDifferences(new Uint32Array(6), a, 2, 3)).toEqual({
    count: 6,
    bounds: { x: 0, y: 0, width: 2, height: 3 },
  })
  expect(() => markDifferences(a, a, 2, 3)).toThrow()
  expect(() => markDifferences(a.slice(), a, 3, 3)).toThrow()
})

it('frames the same pixel area on both plates including tiny changes in every corner', () => {
  for (const [width, height] of [
    [1280, 720],
    [720, 1280],
    [1080, 1080],
  ]) {
    for (const x of [0, 41, width / 2, width - 1])
      for (const y of [0, 9, Math.floor(height / 3), height - 1]) {
        const view = frameChanges({ x, y, width: 1, height: 1 }, width, height)
        expect(view.x).toBeGreaterThanOrEqual(0)
        expect(view.y).toBeGreaterThanOrEqual(0)
        expect(view.x).toBeLessThanOrEqual(x)
        expect(view.y).toBeLessThanOrEqual(y)
        expect(view.x + view.width).toBeGreaterThan(x)
        expect(view.y + view.height).toBeGreaterThan(y)
        expect(view.x + view.width).toBeLessThanOrEqual(width)
        expect(view.y + view.height).toBeLessThanOrEqual(height)
        expect(view.width).toBeGreaterThanOrEqual(width / 6)
        expect(view.height).toBeGreaterThanOrEqual(height / 6)
      }
    const full = { x: 0, y: 0, width, height }
    expect(frameChanges(full, width, height)).toEqual(full)
  }
})

it('stages the original board bounds once, preserving the active draft and earlier strokes', () => {
  const store = createScreen(1)
  const point = {
    tool: 'pin' as const,
    color: 'amber' as const,
    points: [1000, 2000],
  }
  store.setState({
    marks: [point],
    color: 'mint',
    blocking: true,
    body: 'Title',
    tool: 'pin',
  })
  const mark = () =>
    draftDifference(store, { x: 99, y: 452, width: 524, height: 82 }, 1280, 720)
  expect(mark()).toBe(true)
  expect(mark()).toBe(true)
  expect(notePayload(store.getState(), false)).toMatchObject({
    start: 0,
    end: 1,
    body: 'Title',
    blocking: true,
    marks: [
      point,
      { tool: 'box', color: 'mint', points: [711, 6167, 4930, 7528] },
    ],
  })
  expect(store.getState().tool).toBe('move')
  store.getState().clear()
  expect(
    draftDifference(store, { x: 0, y: 0, width: 1280, height: 720 }, 1280, 720),
  ).toBe(true)
  expect(store.getState().marks[0].points).toEqual([0, 0, 10000, 10000])
})

it('refuses a video, a pending post, a reply or a full drawing', () => {
  const box = { x: 0, y: 0, width: 1, height: 1 }
  const store = createScreen(1)
  expect(draftDifference(createScreen(24), box, 720, 1280)).toBe(false)
  store.setState({ posting: true })
  expect(draftDifference(store, box, 720, 1280)).toBe(false)
  store.setState({
    posting: false,
    reply: { id: 'test' } as NonNullable<
      ReturnType<typeof store.getState>['reply']
    >,
  })
  expect(draftDifference(store, box, 720, 1280)).toBe(false)
  store.setState({
    reply: null,
    marks: Array(12).fill({ tool: 'pin', color: 'rose', points: [20, 20] }),
  })
  expect(draftDifference(store, box, 720, 1280)).toBe(false)
  expect(store.getState().marks).toHaveLength(12)
})
