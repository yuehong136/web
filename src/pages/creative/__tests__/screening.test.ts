import { expect, it } from 'vitest'
import type { Feedback, Mark } from '@/api/creative-reviews'
import { newId } from '@/api/creative'
import {
  brushCapacity,
  createScreen,
  dragMark,
  groupNotes,
  hasDraft,
  inSpan,
  notePayload,
  reviewPoint,
  stamp,
  validStroke,
} from '../screening-model'
const note: Feedback = {
  id: newId(),
  author: 'G',
  guest: true,
  shared: true,
  body: 'x',
  marks: [],
  start: 10,
  end: 20,
  thread_id: null,
  blocking: false,
  resolved: false,
  created_at: 'now',
}
it('shows inclusive out, posts the exclusive end, and never seeks beyond the final frame', () => {
  const room = createScreen(48)
  const { mark, seek } = room.getState()
  seek(24)
  mark('in')
  seek(90)
  mark('out')
  const range = room.getState().range!
  expect(range).toEqual({ start: 24, end: 48 })
  expect(stamp(range)).toBe('00:00:01:00 – 00:00:01:23')
  expect(inSpan(47, range)).toBe(true)
  expect(inSpan(48, range)).toBe(false)
  seek(-1)
  mark('out')
  expect(room.getState().range).toEqual({ start: 0, end: 1 })
})
it('updates focus when browsing but keeps the draft range and reply audience fixed', () => {
  const room = createScreen(96)
  const { seek, jump, freeze, clear } = room.getState()
  jump(note)
  expect(room.getState().loop).toBe(true)
  clear()
  seek(30)
  freeze()
  room.setState({ body: '  trim  ', blocking: true })
  expect(hasDraft(room.getState())).toBe(true)
  jump(note)
  jump(note, true)
  expect(notePayload(room.getState(), false)).toMatchObject({
    body: 'trim',
    start: 30,
    end: 31,
    blocking: true,
    to_guest: false,
    thread_id: null,
  })
  expect(notePayload(room.getState(), true).blocking).toBe(false)
  clear()
  jump(note, true)
  seek(23)
  room.getState().mark('out')
  expect(notePayload(room.getState(), false)).toMatchObject({
    start: 10,
    end: 20,
    thread_id: note.id,
    to_guest: true,
    blocking: false,
  })
  expect(notePayload(room.getState(), true).to_guest).toBe(false)
})
it('keeps replies in their own threads when server order changes', () => {
  const other = { ...note, id: newId(), start: 1, end: 5 }
  const comment = { ...note, id: newId(), thread_id: note.id }
  const { roots, replies } = groupNotes([comment, note, other])
  expect(roots).toEqual([other, note])
  expect(replies.get(note.id)).toEqual([comment])
})
it('normalizes against the image itself and rejects empty strokes', () => {
  expect(
    reviewPoint(300, 50, { width: 400, height: 200, left: 100, top: 0 }),
  ).toEqual([5000, 2500])
  expect(
    reviewPoint(80, 1000, { width: 400, height: 200, left: 100, top: 0 }),
  ).toEqual([0, 10000])
  const mark: Mark = { tool: 'box', points: [0, 1], color: 'mint' }
  expect(validStroke(dragMark(mark, [0, 2], 512))).toBe(false)
  expect(validStroke(dragMark(mark, [2, 2], 512))).toBe(true)
  let line: Mark = { ...mark, tool: 'draw' }
  for (let i = 0; i < 1400; i++) line = dragMark(line, [i, i], 512)
  expect(line.points.length).toBeLessThanOrEqual(512)
  expect(line.points.slice(-2)).toEqual([1399, 1399])
  expect(brushCapacity(Array(12).fill(mark))).toBe(0)
  expect(brushCapacity(Array(4).fill({ ...mark, points: Array(512) }))).toBe(0)
})
