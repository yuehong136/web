import { expect, it } from 'vitest'
import { newId } from '@/api/creative'
import type { Cut } from '@/api/creative-document'
import { audio, library, documentA, picture } from './studio-fixtures'
import {
  groupShots,
  divide,
  moveScene,
  mergeBefore,
  duplicateScene,
  sceneCopyName,
  sceneTree,
} from '../scene-tree'
import {
  addVersion,
  bind,
  changeLine,
  resizeCue,
  applySuggestion,
  acceptVoice,
  createLine,
} from '../scene-edits'
import { TICK } from '../dialogue-clock'
import { indexCut, split } from '../timeline'
import { validateEdit } from '../edit-policy'
const tree = (doc: Cut) => sceneTree(doc, indexCut(doc, library))
it('groups repeated shots, nests episodes, moves and copies complete sequences with independent dialogue IDs', () => {
  const splitCut = split(
    documentA,
    indexCut(documentA, library).video[0],
    24,
  ).document
  const doc = groupShots(splitCut, 'Sea')
  const { blocks } = tree(doc)
  expect(blocks.map((b) => b.items.length)).toEqual([2, 1])
  const moved = moveScene(doc, blocks[1], blocks[0])
  expect(moved.document.clips[0]).toBe(doc.clips[2])
  expect(moved.document.audio).toBe(doc.audio)
  validateEdit(doc, moved.document, library)
  const more = divide(doc, blocks[0].items[1])
  expect(tree(more).blocks).toHaveLength(3)
  const episodes = divide(more, tree(more).blocks[1].items[0], 'Long night')
  expect(tree(episodes).chapters.map((c) => c.blocks.length)).toEqual([1, 2])
  validateEdit(more, episodes, library)
  const merged = mergeBefore(episodes, tree(episodes).blocks[2])
  const first = merged.clips[0]
  const line = createLine(first, 0, 'First line')
  const withLine = changeLine(merged, first.id, line)
  const copy = duplicateScene(
    withLine,
    tree(withLine).blocks[0],
    'Copy',
  ).document
  expect(copy.clips[1].script?.lines[0].id).not.toEqual(line.id)
  expect(copy.clips[1].take_id).toEqual(first.take_id)
  validateEdit(merged, copy, library)
  const broken = {
    ...copy,
    clips: [copy.clips[2], copy.clips[0], copy.clips[3], copy.clips[1]],
  }
  expect(() => validateEdit(copy, broken, library)).toThrow('scene_gap')
})
it('retains old looks per use until explicitly updated or marked as an exception', () => {
  const doc = groupShots(documentA, 'Bay')
  const role = newId(),
    first = { id: newId(), name: 'boat', asset_id: picture.id, note: 'red' }
  const next = { ...first, id: newId(), note: 'green' }
  const [a, b] = doc.clips.map((c) => c.id)
  const pinned = bind(
    addVersion(doc, role, 'prop', first),
    new Set([a, b]),
    role,
    first.id,
  )
  const revised = addVersion(pinned, role, 'prop', next)
  expect(tree(revised).risks.size).toBe(2)
  const applied = bind(revised, new Set([b]), role, next.id)
  expect(tree(applied).risks).toEqual(new Set([a]))
  const approved = bind(applied, new Set([a]), role, first.id, 'Dream')
  expect(tree(approved).risks.size).toBe(0)
  validateEdit(pinned, approved, library)
  expect(approved.clips[0].take_id).toBe(doc.clips[0].take_id)
  const forged = structuredClone(approved)
  forged.book!.roles[0].versions[0].note = 'New'
  expect(() => validateEdit(approved, forged, library)).toThrow('look_changed')
})
it('bounds spoken ranges to neighbors and rejects stale script or audio suggestions', () => {
  const doc = groupShots(documentA, 'Bay')
  const a = doc.clips[0]
  const first = { ...createLine(a, 0, 'A'), end: TICK * 10 }
  const snd = createLine(a, 20, 'B')
  const withLines = changeLine(changeLine(doc, a.id, first), a.id, snd)
  const longer = resizeCue(withLines.clips[0], first, 'end', TICK * 44)
  expect(longer.end).toBe(TICK * 20)
  const voiced = acceptVoice(withLines, withLines, a.id, first.id, audio)
  expect(voiced.clips[0].script?.lines[0].voice?.samples).toBe(TICK * 10)
  const proposal = { clip_id: a.id, cue_id: first.id, text: 'C' }
  const adopted = applySuggestion(voiced, voiced, proposal)
  expect(adopted.clips[0].script?.lines[0].voice).toBeNull()
  expect(() => applySuggestion(adopted, voiced, proposal)).toThrow(
    'revision_changed',
  )
  expect(() => acceptVoice(adopted, voiced, a.id, first.id, audio)).toThrow(
    'revision_changed',
  )
})

it('names repeated variations once and preserves a unique suffix at the title limit', () => {
  const episode = {
    id: newId(),
    title: 'Cut',
    scenes: ['夜 2', '夜 2 副本', '夜 2 副本 2'].map((title) => ({
      id: newId(),
      note: '',
      title,
    })),
  }
  expect(sceneCopyName(episode, '夜 2 副本 2', '副本')).toBe('夜 2 副本 3')
  expect(sceneCopyName(episode, '夜 2 副本 副本', '副本')).toBe('夜 2 副本 3')
  episode.scenes.push({ id: newId(), note: '', title: 'Sky copy' })
  expect(sceneCopyName(episode, 'Sky copy', 'copy')).toBe('Sky copy 2')
  const long = 'x'.repeat(116) + '🌊AB'
  expect(sceneCopyName(episode, long, '副本')).toBe('x'.repeat(116) + ' 副本')
})
