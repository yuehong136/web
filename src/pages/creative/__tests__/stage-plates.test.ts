import { webcrypto } from 'node:crypto'
import { afterEach, beforeEach, it, expect, vi } from 'vitest'
import { newId } from '@/api/creative'
import type { Asset, Cut } from '@/api/creative-document'
import { createDesk, libraryOf } from '@/pages/creative/desk'
import { newLayer } from '@/pages/creative/edit-policy'
import { insertPlates } from '@/pages/creative/stage/plate-board'
import {
  wardrobePlate,
  compositeMatte,
  partBounds,
} from '@/pages/creative/stage/plates'
import { rev, picture, blank, library } from './studio-fixtures'

beforeEach(() => vi.stubGlobal('crypto', webcrypto))
afterEach(() => vi.unstubAllGlobals())
function plate(piece: string, x = 0, width = 1000): Asset {
  return {
    ...picture,
    id: newId(),
    properties: { ...picture.properties, width: width * 1.28 },
    origin: {
      kind: 'upload',
      kit: 'stage-frame/1',
      piece,
      plate: { format: 'wide', frame: 156, x, y: 0, width, height: 1000 },
    },
  }
}
it('separates hair, armour, cloth and the remaining figure without requiring a character name', () => {
  expect(
    ['Hair', 'Strand', 'JadePlate', 'BackBanner', 'Skin'].map(wardrobePlate),
  ).toEqual(['hair', 'hair', 'plate', 'banner', 'figure'])
})
it('fits the icon to actual visible geometry, excluding near-transparent shadow noise', () => {
  const pixels = new Uint8ClampedArray(5 * 3 * 4)
  expect(partBounds(pixels, 5, 3)).toBeUndefined()
  pixels[3] = 1
  pixels[(1 * 5 + 2) * 4 + 3] = 255
  pixels[(2 * 5 + 4) * 4 + 3] = 128
  expect(partBounds(pixels, 5, 3)).toEqual({ x: 2, y: 1, width: 3, height: 2 })
})
it('restores partial edge coverage and cast shadows while leaving transparent pixels empty', () => {
  const under = new Uint8ClampedArray([
    255, 180, 32, 255, 0, 102, 222, 255, 78, 123, 188, 255, 44, 99, 123, 255,
    255, 0, 100, 255,
  ])
  const over = new Uint8ClampedArray([
    210, 90, 13, 255, 20, 108, 224, 255, 78, 123, 188, 255, 243, 17, 166, 255,
    0, 255, 100, 255,
  ])
  const layer = new Uint8ClampedArray([
    0, 0, 0, 0, 90, 104, 220, 64, 0, 0, 0, 0, 200, 30, 120, 255, 1, 5, 15, 1,
  ])
  compositeMatte(under, over, layer)
  expect(layer[3]).toBeGreaterThan(0)
  expect(layer[7]).toBe(64)
  expect(layer[11]).toBe(0)
  for (let i = 0; i < layer.length; i += 4) {
    const alpha = layer[i + 3] / 255
    for (let c = i; c < i + 3; c++)
      expect(
        Math.abs(
          Math.round(layer[c] * alpha + under[c] * (1 - alpha)) - over[c],
        ),
      ).toBeLessThanOrEqual(1)
  }
})
it('adds all parts as one reversible edit and retains both the selected shot and its frame', () => {
  const items = [
    plate('set'),
    plate('figure', 200, 500),
    plate('hair', 250, 150),
    plate('prop', 600, 100),
  ]
  const assets = libraryOf([...library.values(), ...items])
  const store = createDesk(rev, () => assets, 'cut')
  const shot = rev.document.clips[1].id
  store.getState().move(83, shot)
  expect(store.getState().edit((doc) => insertPlates(doc, items))).toBe(true)
  store.getState().setView('board')
  const { doc, layer, past } = store.getState()
  expect(doc.clips).toBe(rev.document.clips)
  expect(past).toHaveLength(1)
  expect(doc.board.layers.map((l) => l.asset_id)).toEqual(
    items.map((a) => a.id),
  )
  expect(doc.board.layers[1]).toMatchObject({
    id: layer,
    x: 200,
    y: 0,
    width: 500,
    height: 1000,
  })
  expect(store.getState()).toMatchObject({ focus: shot, frame: 83 })
  store.getState().undo()
  expect(store.getState().doc).toBe(rev.document)
  store.getState().undo(true)
  expect(store.getState()).toMatchObject({ doc, layer, focus: shot, frame: 83 })
})
it('fills an empty board but centres the entire aperture over an existing portrait composition', () => {
  const items = [plate('figure', 0, 275), plate('prop', 275, 725)]
  const original = newLayer('image', { asset_id: picture.id, locked: true })
  const tall: Cut = { ...blank, board: { ...blank.board, format: 'tall' } }
  expect(insertPlates(tall, items).document.board.format).toBe('wide')
  const {
    document: { board },
  } = insertPlates(
    { ...tall, board: { ...tall.board, layers: [original] } },
    items,
  )
  expect(board.format).toBe('tall')
  expect(board.layers[0]).toBe(original)
  expect(board.layers[1]).toMatchObject({
    x: 0,
    y: 342,
    width: 275,
    height: 316,
  })
  expect(board.layers[2]).toMatchObject({
    x: 275,
    y: 342,
    width: 725,
    height: 316,
  })
  expect(() =>
    insertPlates(
      { ...tall, board: { ...tall.board, layers: Array(47).fill(original) } },
      items,
    ),
  ).toThrow('object_limit')
  expect(() => insertPlates({ ...tall, format: 'tall' }, items)).toThrow(
    'invalid_media',
  )
})
