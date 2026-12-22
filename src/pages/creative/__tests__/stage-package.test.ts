import { createHash, webcrypto } from 'node:crypto'
import { afterEach, beforeEach, it, expect, vi } from 'vitest'
import { newId } from '@/api/creative'
import type { Asset } from '@/api/creative-document'
import { at, emptyTake, clipTake, setKeys } from '@/pages/creative/stage/curves'
import { verifyShot } from '@/pages/creative/stage/scene-package'
import {
  appendShots,
  indexCut,
  trim,
  split,
  substitute,
} from '@/pages/creative/timeline'
import { libraryOf } from '@/pages/creative/desk'
import { corresponding } from '@/pages/creative/stage/attempt'
import { blank, picture, receipt } from './studio-fixtures'

beforeEach(() => vi.stubGlobal('crypto', webcrypto))
afterEach(() => {
  vi.unstubAllGlobals()
})

function fixture() {
  const take = emptyTake(120)
  take.tracks.turn = [
    { frame: 0, value: 0, ease: 'linear' },
    { frame: 119, value: 119, ease: 'linear' },
  ]
  const motion = createHash('sha256')
    .update(
      JSON.stringify(take, (_, v) =>
        v && typeof v === 'object' && !Array.isArray(v)
          ? Object.fromEntries(
              Object.keys(v)
                .sort()
                .map((k) => [k, v[k]]),
            )
          : v,
      ),
    )
    .digest('hex')
  const asset: Asset = {
    ...picture,
    id: newId(),
    kind: 'video',
    properties: { ...picture.properties, frames: 120 },
    origin: { kind: 'performance', source_id: newId(), motion },
  }
  const doc = appendShots(blank, [{ title: 'Rise', asset }]).document
  const library = libraryOf([asset])
  const clip = doc.clips[0]
  clip.performance = take
  asset.origin.clip_id = clip.id
  const initial = indexCut(doc, library).video[0]
  return { doc, asset, take, library, initial }
}
it('retains the accepted motion digest and exact source window across reversible trims', async () => {
  const { doc, library, initial, asset, take } = fixture()
  const short = trim(doc, initial, 'in', 40, library)
  const first = indexCut(short, library).video[0]
  const next = trim(short, first, 'out', -35, library)
  const shot = indexCut(next, library).video[0]
  expect(shot.clip.performance).toBe(take)
  expect(shot.clip.frames).toBe(45)
  const view = clipTake(shot.clip, asset)!
  expect(view.frames).toBe(45)
  expect(at(view, 'turn', 0)).toBe(40)
  expect(at(view, 'turn', 44)).toBe(84)
  expect(await verifyShot(shot)).toEqual({ id: asset.origin.source_id })
  const changed = {
    ...shot,
    clip: { ...shot.clip, performance: setKeys(view, { gripL: 50 }, 8) },
  }
  expect(await verifyShot(changed)).toEqual({ issue: 'pgPackOld' })
  const back = trim(short, first, 'in', -40, library)
  expect(back.clips[0]).toEqual(initial.clip)
  const two = split(next, shot, 20).document.clips
  expect(two[0].performance).toBe(take)
  expect(at(two[1].performance!, 'turn', 0)).toBe(60)
  expect(substitute(next, shot, picture).document.clips[0].performance).toEqual(
    view,
  )
})
it('checks each source instead of accepting lookalike edits or another placement', async () => {
  const { initial, asset, take } = fixture()
  expect(await verifyShot({ ...initial, asset: undefined })).toEqual({
    issue: 'pgPackMissing',
  })
  expect(
    await verifyShot({ ...initial, clip: { ...initial.clip, id: newId() } }),
  ).toEqual({ issue: 'pgPackOld' })
  expect(
    await verifyShot({
      ...initial,
      clip: { ...initial.clip, performance: setKeys(take, { gripL: 2 }, 34) },
    }),
  ).toEqual({ issue: 'pgPackOld' })
  expect(
    await verifyShot({
      ...initial,
      asset: { ...asset, origin: { ...asset.origin, motion: '0'.repeat(64) } },
    }),
  ).toEqual({ issue: 'pgPackOld' })
})
it('recovers only the intended export in the same revision', () => {
  const base = {
    ...receipt,
    kind: 'package' as const,
    clip_id: null,
    attempt: 'a'.repeat(64),
  }
  const item = {
    ...base,
    scenes: {
      stage: 'assemble' as const,
      done: 3,
      total: 3,
      frames: 180,
      titled: false,
    },
  }
  expect(
    corresponding([base, { ...item, revision_id: newId() }, item], {
      kind: 'package',
      digest: item.attempt,
      revision: item.revision_id,
      clip: null,
    }),
  ).toBe(item)
})
