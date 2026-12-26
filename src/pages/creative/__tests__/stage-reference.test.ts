import { expect, it } from 'vitest'
import { stageOverlayOpen } from '@/pages/creative/stage/shortcuts'
import { data, rev, library, picture } from './studio-fixtures'
import { newId } from '@/api/creative'
import type { Clip, Revision, Asset } from '@/api/creative-document'
import { libraryOf } from '@/pages/creative/desk'
import { at, emptyTake } from '@/pages/creative/stage/curves'
import { writePose } from '@/pages/creative/stage/pickup'
import { pickupReport } from '@/pages/creative/stage/junctions'
import {
  priorPerformances,
  savedPerformance,
} from '@/pages/creative/stage/reference'

const first = { start: 24, end: 48 }
const prior = writePose(emptyTake(120), first, { rollL: 5 }, 30)
const current = writePose(emptyTake(120), first, { rollL: 31 }, 30)
const clip = { ...rev.document.clips[0], frames: 120, performance: current }
function saved(changes: Partial<Clip> = {}): Revision {
  return {
    ...rev,
    document: {
      ...rev.document,
      clips: [{ ...clip, performance: prior, ...changes }],
    },
  }
}
it('offers older versions of this branch only, never a private history in a shared session', () => {
  const head = { ...rev, id: newId(), number: 2 }
  const project = {
    ...data,
    revision: head,
    history: [
      head,
      rev,
      { ...rev, id: newId(), branch_id: newId() },
      { ...head, id: newId(), number: 3 },
    ],
  }
  expect(priorPerformances(project, false)).toEqual([rev])
  expect(priorPerformances(project, true)).toEqual([])
})
it('compares a revised pickup to the actual earlier performance, including its own overlays', () => {
  const other = saved()
  const text = JSON.stringify([other, clip])
  const base = savedPerformance(rev, other, clip, library, current)!
  expect(base).toBe(prior)
  expect(at(base, 'rollL', 30)).toBe(5)
  expect(
    pickupReport(base, current, { start: 0, end: 120 }, ['rollL']),
  ).toMatchObject({ count: 22, peak: 30 })
  expect(JSON.stringify([other, clip])).toBe(text)
})
it('rejects stale, unrelated and incompatible references, including an unavailable original clock', () => {
  for (const item of [
    undefined,
    { ...saved(), branch_id: newId() },
    { ...saved(), id: newId() },
    { ...saved(), number: 3 },
    saved({ id: newId() }),
    saved({ shot_id: newId() }),
    saved({ frames: 119 }),
    saved({ in_frame: 1 }),
    saved({ performance: undefined }),
    saved({ performance: emptyTake(130) }),
    saved({ performance: { ...prior, rig: 'other/1' } }),
  ]) {
    expect(savedPerformance(rev, item, clip, library, current)).toBeUndefined()
  }
})
it('compares with a take another version of the figure played, as long as that figure can still be loaded', () => {
  const earlier = { ...prior, rig: 'lan/1' }
  const now = { ...current, rig: 'lan/2' }
  const item = saved({ performance: earlier })
  expect(savedPerformance(rev, item, clip, library, now)).toBe(earlier)
  const own = { ...prior, rig: 'other/1' }
  const cast = [{ rig: 'other/1', asset: 'a'.repeat(64), label: 'Other' }]
  const old = saved({ performance: own })
  expect(savedPerformance(rev, old, clip, library, now)).toBeUndefined()
  expect(savedPerformance(rev, old, clip, library, now, cast)).toBe(own)
})
it('uses the source clock of an adopted and trimmed take instead of fitting the old animation again', () => {
  const edit = { ...clip, frames: 90, in_frame: 12 }
  const past = saved({ frames: 90, in_frame: 12 })
  const video: Asset = {
    ...picture,
    kind: 'video',
    origin: {
      kind: 'performance',
      source_id: newId(),
      revision_id: rev.id,
      clip_id: clip.id,
      motion: '1'.repeat(64),
    },
    properties: { ...picture.properties, frames: 120 },
  }
  const match = savedPerformance(
    rev,
    past,
    edit,
    libraryOf([video]),
    emptyTake(90),
  )!
  expect(match.frames).toBe(90)
  expect(at(match, 'rollL', 18)).toBe(at(prior, 'rollL', 30))
})
it('returns the arrows to the timeline after Base UI hides its menu without unmounting the listbox', () => {
  const root = document.createElement('div')
  const portal = document.createElement('div')
  const list = document.createElement('div')
  root.append(portal)
  portal.append(list)
  document.body.append(root)
  try {
    for (const role of ['dialog', 'alertdialog', 'listbox', 'menu']) {
      list.setAttribute('role', role)
      expect(stageOverlayOpen(root)).toBe(true)
      portal.hidden = true
      expect(stageOverlayOpen(root)).toBe(false)
      portal.hidden = false
      expect(stageOverlayOpen(root)).toBe(true)
    }
  } finally {
    root.remove()
  }
})
