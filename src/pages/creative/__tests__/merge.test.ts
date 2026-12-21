import { expect, it } from 'vitest'
import { documentA, data } from './studio-fixtures'
import {
  changedFields,
  directionChanges,
  conflictTitle,
  itemNames,
  remaining,
  unlocked,
  type Conflict,
} from '../merge-model'
import type { Label } from '../common'
const tx = (key: Label, values?: Record<string, string | number>) =>
  key + (values?.n ?? '')
const ids = documentA.clips.map((c) => c.id)
const names = itemNames([documentA], data.assets)
const scene: Conflict = {
  key: 'clips/' + ids[0],
  base: { frames: 100 },
  current: { frames: 80, locked: false },
  incoming: { frames: 74, locked: false },
}
const color: Conflict = {
  key: 'board/color',
  base: '#000000',
  current: '#FFAAAA',
  incoming: '#FFFFFF',
}
it('identifies clips by title, shows differing fields only and distinguishes repeated uses', () => {
  expect(conflictTitle(scene.key, names, tx)).toBe('tmClip · #1 A')
  expect(changedFields(scene, names, tx, 6)).toEqual([
    {
      label: 'tmClip · rvLength',
      values: ['frames100', 'frames80', 'frames74'],
    },
  ])
  expect(
    changedFields(
      {
        ...scene,
        key: 'clips/order',
        base: ids,
        current: ids,
        incoming: ids.toReversed(),
      },
      names,
      tx,
      4,
    )[0].values[2],
  ).toContain('#2 B')
  expect(changedFields(color, names, tx, 4)[0].values).toEqual([
    color.base,
    color.current,
    color.incoming,
  ])
})
it('cycles only unresolved rows and makes removals of locks visible', () => {
  const pending = [scene, color]
  expect(remaining({}, pending, 0)).toBe(color.key)
  expect(remaining({ [color.key]: 'incoming' }, pending, 1)).toBe(scene.key)
  expect(
    remaining({ [color.key]: 'current', [scene.key]: 'incoming' }, pending, 1),
  ).toBeUndefined()
  const locked = {
    ...documentA,
    clips: documentA.clips.map((c) => ({ ...c, locked: true })),
  }
  expect(unlocked(locked, documentA)).toBe(2)
  expect(unlocked(documentA, locked)).toBe(0)
})
it('prevents large collection comparisons from flooding the dialog', () => {
  const rows = changedFields(
    { ...scene, current: Array(1000).fill(1), incoming: Array(1000).fill(2) },
    names,
    tx,
    12,
  )
  expect(rows).toHaveLength(13)
})

it('names the actual conflict field and shows independent direction changes in context', () => {
  const s = documentA.shots[0]
  const title = {
    key: 'shots/' + s.id + '/title',
    base: 'A',
    current: 'B',
    incoming: 'C',
  }
  expect(changedFields(title, names, tx, 6)).toEqual([
    { label: 'tmShot · rvTitleDelta', values: ['A', 'B', 'C'] },
  ])
  const next = {
    ...documentA,
    shots: [{ ...s, title: 'B', note: 'Mist' }, ...documentA.shots.slice(1)],
  }
  expect(directionChanges(documentA, next)).toMatchObject([
    { title: 'B', label: 'notes', after: 'Mist' },
  ])
})
