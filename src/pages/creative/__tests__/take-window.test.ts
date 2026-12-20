import { expect, it } from 'vitest'
import { newId } from '@/api/creative'
import type { Asset } from '@/api/creative-document'
import { addLayer, newLayer, validateEdit } from '../edit-policy'
import { indexCut, patchById } from '../timeline'
import { createDesk, libraryOf } from '../desk'
import {
  aimAt,
  auditionDesign,
  auditionRange,
  defaultMoves,
  initialWindow,
  maxTrial,
  putKey,
  resizeKeys,
  setBoundary,
} from '../take-window'
import {
  alternate,
  audio,
  documentA,
  picture,
  rev,
  library,
} from './studio-fixtures'

it('auditions the addressed half-open interval, including the last frame, without losing source time or touching a repeated use or locked audio', () => {
  const video: Asset = {
    ...picture,
    kind: 'video',
    properties: { ...picture.properties, frames: 180 },
  }
  const media = libraryOf([video, alternate, audio])
  const first = documentA.clips[0]
  const doc = {
    ...documentA,
    clips: [
      { ...first, in_frame: 25 },
      { ...first, id: newId(), locked: true },
    ],
    audio: documentA.audio.map((a) => ({ ...a, locked: true })),
  }
  for (const [start, end] of [
    [0, 72],
    [0, 1],
    [8, 71],
    [18, 72],
    [71, 72],
  ]) {
    const store = createDesk({ ...rev, document: doc }, () => media)
    expect(
      store
        .getState()
        .audition('swap', (d) =>
          auditionRange(
            d,
            media,
            { target_id: first.id, start, end, frame: start },
            alternate,
          ),
        ),
    ).toBe(true)
    expect(store.getState().doc).toBe(doc)
    const next = store.getState().trial!.edit.document
    validateEdit(doc, next, media)
    const tl = indexCut(next, media)
    expect(tl.end).toBe(144)
    expect(tl.at(72)?.clip).toBe(doc.clips[1])
    expect(next.audio).toBe(doc.audio)
    expect(store.getState().frame).toBe(start)
    for (let frame = 0; frame < 72; frame++) {
      const item = tl.at(frame)!
      const inside = frame >= start && frame < end
      expect(item.asset).toBe(inside ? alternate : video)
      if (!inside)
        expect(item.clip.in_frame + frame - item.start).toBe(25 + frame)
    }
    store.getState().adopt()
    store.getState().undo()
    expect(store.getState().doc).toBe(doc)
  }
  expect(() =>
    auditionRange(
      doc,
      media,
      { target_id: doc.clips[1].id, start: 2, end: 3, frame: 2 },
      alternate,
    ),
  ).toThrow('placement_locked')
  expect(() =>
    auditionRange(
      doc,
      media,
      { target_id: first.id, start: 2, end: 73, frame: 2 },
      alternate,
    ),
  ).toThrow('frame_range')
})
it('changes a live image and caption together and never flattens the composition', () => {
  const image = newLayer('image', {
    asset_id: picture.id,
    x: -40,
    fit: 'cover',
    opacity: 70,
  })
  const text = newLayer('text', { text: 'Before', font: 'test' })
  const doc = addLayer(addLayer(documentA, image).document, text).document
  const patch = (locked = false) =>
    auditionDesign(
      {
        ...doc,
        board: {
          ...doc.board,
          layers: patchById(doc.board.layers, text.id, { locked }),
        },
      },
      library,
      { target_id: image.id, text_id: text.id },
      { picture_id: alternate.id, caption: 'After' },
    )
  expect(patch().document.board.layers).toEqual([
    { ...image, asset_id: alternate.id },
    { ...text, text: 'After' },
  ])
  expect(() => patch(true)).toThrow('placement_locked')
  expect(doc.board.layers[1]).toBe(text)
})
it('bounds trims to a twelve-second sample, and keeps the cursor and retimed keys inside', () => {
  const start = initialWindow(700, 500)
  expect(start.end - start.start).toBe(maxTrial)
  const clip = setBoundary(start, 'end', 700, 700)
  expect(clip.start).toBe(700 - maxTrial)
  expect(setBoundary(clip, 'start', 700, 700)).toEqual({
    start: 699,
    end: 700,
    frame: 699,
  })
  const path = defaultMoves({ start: 4, end: 29, frame: 15 })
  expect(aimAt(path, 16).zoom).toBeCloseTo(109)
  const keyed = putKey(path, { at: 16, x: 300, y: 540, zoom: 145 })
  expect(
    resizeKeys(keyed, { start: 5, end: 18, frame: 8 }).map((k) => k.at),
  ).toEqual([5, 11, 17])
  expect(resizeKeys(keyed, { start: 6, end: 8, frame: 6 })).toEqual([
    { ...keyed[0], at: 6 },
    { ...keyed[2], at: 7 },
  ])
})
