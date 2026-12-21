import { expect, it } from 'vitest'
import { describePlacement } from '../shot-details'
import type { Asset, Cut, Revision } from '@/api/creative-document'
import { newId } from '@/api/creative'
import {
  appendShots,
  indexCut,
  patchById,
  placeAudio,
  split,
  substitute,
  timecode,
  trim,
} from '../timeline'
import { createDesk, libraryOf, liveDocument, isDirty } from '../desk'
import { addLayer, newLayer } from '../edit-policy'

const empty: Cut = {
  schema_version: 'studio/1',
  format: 'wide',
  board: { format: 'wide', color: '#141718', layers: [] },
  shots: [],
  clips: [],
  audio: [],
}
function source(kind: Asset['kind'], frames = 72): Asset {
  return {
    id: newId(),
    kind,
    name: kind,
    created_at: '',
    origin: { kind: 'upload' },
    size: 20,
    digest: '0'.repeat(64),
    properties: {
      frames: kind === 'image' ? 0 : frames,
      sound: kind !== 'image',
      width: 300,
      height: 300,
    },
    variants: ['proxy', 'original'],
  }
}
const a = source('video'),
  b = source('image'),
  c = source('video', 6)
const library = libraryOf([a, b, c])
const initial = appendShots(
  empty,
  [
    { title: 'A', asset: a },
    { title: 'B', asset: b },
  ],
  true,
).document
const revision = (document: Cut): Revision => ({
  id: newId(),
  document,
  number: 1,
  parent_id: null,
  branch_id: newId(),
  label: 'A',
  created_at: '',
})
const desk = (doc = initial) => createDesk(revision(doc), () => library)

it('uses a half-open integer frame clock and preserves the original audio across split and single-use audition', () => {
  const d = desk()
  expect(indexCut(initial, library).at(72)?.shot.title).toBe('B')
  d.getState().edit((doc) => split(doc, indexCut(doc, library).video[0], 42))
  const original = d.getState().doc
  const item = indexCut(original, library).at(42)!
  expect(item.clip.in_frame).toBe(42)
  const test = () =>
    d.getState().audition('swap', (doc) => substitute(doc, item, b))
  expect(test()).toBe(true)
  expect(d.getState().doc).toBe(original)
  const live = liveDocument(d.getState())
  const after = indexCut(live, library)
  expect(after.at(41)?.asset).toBe(a)
  expect(after.at(42)?.asset).toBe(b)
  expect(after.at(42)?.shot.takes).toHaveLength(2)
  expect(live.audio).toBe(initial.audio)
  d.getState().discard()
  expect(liveDocument(d.getState())).toBe(original)
  test()
  d.getState().adopt()
  d.getState().undo()
  expect(d.getState().doc).toBe(original)
  d.getState().undo(true)
  expect(indexCut(d.getState().doc, library).at(42)?.asset).toBe(b)
})

it('blocks ripple into a protected use, even with an unsaved unlock and handles short sources', () => {
  const locked = {
    ...initial,
    clips: patchById(initial.clips, initial.clips[1].id, { locked: true }),
  }
  const d = desk(locked)
  const [one, two] = indexCut(locked, library).video
  const shorten = () =>
    d
      .getState()
      .edit((doc) => ({ document: trim(doc, one, 'out', -1, library) }))
  expect(shorten()).toBe(false)
  expect(d.getState().failure).toBe('placement_locked')
  expect(
    d.getState().edit((doc) => ({
      document: {
        ...doc,
        clips: patchById(doc.clips, two.clip.id, { locked: false }),
      },
    })),
  ).toBe(true)
  expect(shorten()).toBe(false)
  d.getState().ack(revision(d.getState().doc))
  expect(isDirty(d.getState())).toBe(false)
  expect(shorten()).toBe(true)
  expect(d.getState().audition('swap', (doc) => substitute(doc, one, c))).toBe(
    false,
  )
  expect(d.getState().failure).toBe('source_too_short')
})

it('stops overlapping sound, groups continuous gestures and retains the editable layer after undo', () => {
  const second = placeAudio(initial.audio, a, 2)
  expect(second.track).toBe('a2')
  expect(() => placeAudio([...initial.audio, second], a, 3)).toThrow(
    'audio_overlap',
  )
  const d = desk()
  d.getState().setView('board')
  const layer = newLayer('rect')
  d.getState().edit((doc) => addLayer(doc, layer))
  for (const x of [20, 40, 60])
    d.getState().edit(
      (doc) => ({
        document: {
          ...doc,
          board: { ...doc.board, layers: [{ ...layer, x }] },
        },
      }),
      'drag',
    )
  d.getState().undo()
  expect(d.getState().doc.board.layers).toEqual([layer])
  d.getState().undo()
  expect(isDirty(d.getState())).toBe(false)
})

it('finds every cut boundary in an indexed 1920-shot project including the final frame', () => {
  const large = appendShots(
    empty,
    Array.from({ length: 1920 }, (_, n) => ({
      title: String(n),
      asset: b,
      frames: 16,
    })),
  ).document
  const index = indexCut(large, library)
  for (let i = 0; i < 1920; i++) {
    expect(index.at(16 * i)?.index).toBe(i)
    expect(index.at(16 * i + 15)?.index).toBe(i)
  }
  expect(index.at(index.length)).toBeUndefined()
  expect(timecode(index.length)).toBe('00:21:20:00')
})

it('changes a single split title without renaming the adjacent slate or rewriting its source', () => {
  const part = split(initial, indexCut(initial, library).video[0], 20).document
  const changed = describePlacement(part, part.clips[1].id, 'title', 'Insert')
  const edited = indexCut(changed, library)
  expect(edited.video.map((item) => item.shot.title)).toEqual([
    'A',
    'Insert',
    'B',
  ])
  expect(edited.video[0].clip.take_id).toBe(part.clips[0].take_id)
  expect(edited.video[1].clip.take_id).not.toBe(part.clips[0].take_id)
  expect(edited.video[1].asset).toBe(a)
})

it('returns from a proposed cut to the original board, layer, position and drawer', () => {
  const board = addLayer(initial, newLayer('rect', {})).document
  const d = desk(board)
  d.getState().setView('board')
  d.getState().inspect('agent', true)
  d.getState().move(84, board.clips[1].id)
  const run = () =>
    d
      .getState()
      .audition('plan', (doc) =>
        appendShots(doc, [{ title: 'Extra', asset: b }]),
      )
  expect(run()).toBe(true)
  expect(d.getState().view).toBe('cut')
  expect(d.getState().focus).not.toBe(board.clips[1].id)
  d.getState().discard()
  expect(d.getState()).toMatchObject({
    view: 'board',
    layer: board.board.layers[0].id,
    focus: board.clips[1].id,
    frame: 84,
    right: 'agent',
    mobile: 'right',
  })
  expect(d.getState().past).toHaveLength(0)
  run()
  d.getState().adopt()
  expect(d.getState().doc.clips).toHaveLength(3)
  d.getState().undo()
  expect(d.getState().doc).toBe(board)
  expect(d.getState().layer).toBe(board.board.layers[0].id)
})
it('chooses a still review for an earlier artboard and restores the current filmstrip when dismissed', () => {
  const d = desk()
  const proof = addLayer(empty, newLayer('rect', {}))
  d.getState().move(35, initial.clips[0].id)
  d.getState().audition('revision', () => proof)
  expect(d.getState().view).toBe('board')
  d.getState().discard()
  expect(d.getState()).toMatchObject({
    view: 'cut',
    frame: 35,
    layer: '',
    focus: initial.clips[0].id,
  })
})

it('rejects no-op replacements and respects the marked source out-point before preview', () => {
  const item = indexCut(initial, library).video[0]
  expect(() => substitute(initial, item, a)).toThrow('same_source')
  const source = {
    ...a,
    id: newId(),
    properties: { ...a.properties, frames: item.clip.frames + 20 },
  }
  expect(() =>
    substitute(initial, item, source, 8, 7 + item.clip.frames),
  ).toThrow('source_too_short')
  expect(() => substitute(initial, item, source, 21)).toThrow(
    'source_too_short',
  )
  const edit = substitute(initial, item, source, 8, 8 + item.clip.frames)
  expect(edit.document.clips[0]).toMatchObject({
    in_frame: 8,
    frames: item.clip.frames,
  })
  expect(edit.document.audio).toBe(initial.audio)
  const changed = indexCut(edit.document, libraryOf([a, b, c, source])).video[0]
  expect(() => substitute(edit.document, changed, source, 8)).toThrow(
    'same_source',
  )
  expect(
    substitute(edit.document, changed, source, 4).document.clips[0].in_frame,
  ).toBe(4)
})
