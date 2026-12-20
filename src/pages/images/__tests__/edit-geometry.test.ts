import assert from 'node:assert/strict'
import test from 'node:test'
import type { EditMark, EditTask } from '@/api/image-edits'
import {
  blankTask,
  editable,
  extendPath,
  moveMark,
  needsNote,
  position,
  remainingPoints,
  shape,
  supportsTool,
} from '@/pages/images/edit-geometry'

const a = { x: 2300, y: 6700 }
const b = { x: 9300, y: 2900 }
const task = (
  marks: EditMark[],
  mode: EditTask['mode'] = 'guide',
): EditTask => ({ ...blankTask('1'.repeat(32)), mode, marks })

test('pointer offsets use image bounds and clamp at the edge after zoom and scrolling', () => {
  const r = { left: -85.25, top: 40, width: 747.5, height: 362 }
  assert.deepEqual(
    position(r, r.left + r.width * 0.23, r.top + r.height * 0.67),
    a,
  )
  assert.deepEqual(position(r, -900, 480), { x: 0, y: 10000 })
  assert.deepEqual(position(r, 820, -40), { x: 10000, y: 0 })
})
test('selection rectangles normalize reverse drags while an arrow keeps its direction', () => {
  assert.deepEqual(shape('box', [b, a], 900)?.points, [
    { x: 2300, y: 2900 },
    { x: 9300, y: 6700 },
  ])
  assert.deepEqual(shape('arrow', [b, a], 900)?.points, [b, a])
  assert.deepEqual(shape('pin', [b, a], 900)?.points, [a])
  assert.equal(shape('box', [a, a], 800), undefined)
  assert.equal(shape('arrow', [a, a], 800), undefined)
  assert.equal(shape('box', [a, { ...b, y: a.y }], 800), undefined)
})
test('moving any mark preserves geometry, notes and width when one point reaches a bound', () => {
  const mark = { ...shape('brush', [a, b], 650)!, note: 'green' }
  const moved = moveMark(mark, 1300, -5400)
  assert.deepEqual(moved, {
    ...mark,
    points: [
      { x: 3000, y: 3800 },
      { x: 10000, y: 0 },
    ],
  })
  assert.deepEqual(mark.points, [a, b])
  assert.equal(moveMark(moved, 1000, -1000), moved)
})
test('long strokes retain their first and last samples inside both vector budgets', () => {
  for (const available of [2, 3, 31, 256, 1000]) {
    let points = [a]
    for (let x = 0; x <= 9990; x += 10) {
      points = extendPath(points, { x, y: 3000 }, available)
      assert.ok(points.length <= Math.min(256, available))
    }
    assert.deepEqual(points[0], a)
    assert.deepEqual(points.at(-1), { x: 9990, y: 3000 })
  }
  const full = shape('brush', Array(256).fill(a), 900)!
  assert.equal(
    remainingPoints([task(Array(12).fill(full)), task(Array(4).fill(full))]),
    0,
  )
})
test('an eraser protects pixels but cannot express an edit or require a note', () => {
  const ink = shape('box', [a, b], 800)!
  const erase = shape('erase', [a], 800)!
  assert.equal(needsNote(task([erase], 'strict')), 'missingArea')
  assert.equal(needsNote(task([ink, erase], 'strict')), 'missingNote')
  assert.equal(
    needsNote(task([{ ...ink, note: 'edit' }, erase], 'strict')),
    undefined,
  )
  assert.equal(needsNote(task([])), 'missingNote')
  assert.equal(needsNote({ ...task([]), prompt: 'whole' }), undefined)
  assert.equal(supportsTool('strict', 'pin'), false)
  assert.equal(supportsTool('guide', 'erase'), false)
  assert.equal(supportsTool('strict', 'brush'), true)
  assert.equal(editable(), true)
})
