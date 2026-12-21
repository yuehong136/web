import { expect, it } from 'vitest'
import { newId } from '@/api/creative'
import type { Room } from '@/api/creative-reviews'
import { exportTasks } from '../brief-tasks'
import { screeningLabel } from '../screening-model'
const note = {
  id: newId(),
  thread_id: null,
  author: 'hidden owner',
  body: 'raw body',
  start: 82,
  end: 123,
  guest: false,
  blocking: true,
  shared: false,
  resolved: false,
  created_at: 'now',
  marks: [{ tool: 'pin' as const, color: 'mint' as const, points: [10, 25] }],
}
const room: Room = {
  id: newId(),
  title: 'Cut · v3 · Review',
  revision_id: newId(),
  serial: 2,
  number: 3,
  frames: 200,
  width: 512,
  height: 512,
  role: 'owner',
  kind: 'review',
  state: 'open',
  notes: [note],
  decisions: [],
  created_at: 'now',
  updated_at: 'now',
}
const task = {
  note_id: note.id,
  department: 'sound' as const,
  action: 'Wind',
  check: 'No noise',
}
it('exports review coordinates and exact inclusive/exclusive frames without participants or unselected feedback', () => {
  const data = exportTasks(room, [task], false)
  expect(data.tasks[0]).toEqual({
    ...task,
    start_frame: 82,
    end_exclusive: 123,
    blocking: true,
    resolved: false,
    marks: note.marks,
  })
  expect(JSON.stringify(data)).not.toMatch(/hidden owner|raw body/)
  expect(() =>
    exportTasks(room, [{ ...task, note_id: newId() }], true),
  ).toThrow('review_changed')
  expect(screeningLabel('v3', room.title)).toBe(room.title)
  expect(screeningLabel('v3', 'v30')).toBe('v3 · v30')
})
