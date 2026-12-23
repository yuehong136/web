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
import {
  surfaceCandidates,
  verifiedSurface,
} from '@/pages/creative/stage/use-surface-proof'
import type { Receipt } from '@/api/creative-jobs'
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

it('only promotes a completed, asset- and build-bound surface check for the exact live take', async () => {
  const { initial, asset, take } = fixture()
  const scope = {
    id: initial.clip.id,
    frames: take.frames,
    asset: 'a'.repeat(64),
    build: 'b'.repeat(64),
    accepted: asset.origin.source_id!,
  }
  const source = asset.origin.motion!
  const job: Receipt = {
    ...receipt,
    id: scope.accepted,
    clip_id: scope.id,
    kind: 'package',
    bake: {
      frames: 120,
      done: 120,
      source,
      quality: 'fine',
      plan_id: null,
      stage: 'complete',
      mcp: {
        engine: 'Blender',
        asset: scope.asset,
        build: scope.build,
        calls: [],
        protocol: 'stdio',
        skill: 'test',
        version: '1.0.0',
        digest: source,
        considered: ['test'],
      },
      steps: {
        animate_scene: {
          scope: source,
          digest: source,
          replayed: false,
          lab: {
            server: 'blender-mcp',
            ref: 'c'.repeat(40),
            protocol: 'stdio',
            tools: 26,
            calls: [],
            armature: 'Rig',
            data: {
              armatures: 1,
              cameras: 1,
              lights: 2,
              meshes: 21,
              actions: 1,
              materials: 10,
            },
          },
          receipt: {
            frames: 120,
            prop_check: { frames: 120, hits: [38, 39, 40] },
          },
        },
      },
    },
  }
  const latest = {
    ...job,
    id: newId(),
    bake: { ...job.bake!, source: 'd'.repeat(64) },
  }
  const candidates = surfaceCandidates([latest, job], scope)
  expect(candidates.map((v) => v.id)).toEqual([latest.id, job.id])
  const sources = candidates.map((v) => v.source)
  expect(await verifiedSurface(take, sources)).toBe(source)
  expect(candidates[1].check.hits).toEqual([38, 39, 40])
  expect(await verifiedSurface({ ...take, tracks: {} }, sources)).toBeNull()
  expect(
    await verifiedSurface(
      {
        ...take,
        contacts: {
          version: 'contacts/1',
          floor: {
            R: [{ start: 0, end: 120, x: 100, z: 0, yaw: 0 }],
            L: [{ start: 0, end: 120, x: 0, z: 0, yaw: 0 }],
            clearance: 50,
          },
        },
      },
      sources,
    ),
  ).toBeNull()
  expect(surfaceCandidates([{ ...job, state: 'running' }], scope)).toEqual([])
  for (const change of [
    { asset: 'x' },
    { build: 'x' },
    { id: newId() },
    { frames: 119 },
    { build: undefined },
  ]) {
    expect(surfaceCandidates([job], { ...scope, ...change })).toEqual([])
  }
  job.bake!.steps.animate_scene!.receipt.prop_check = {
    frames: 120,
    hits: [],
    prop_visible: false,
  }
  expect(surfaceCandidates([job], scope)).toEqual([])
  expect(surfaceCandidates([job], { ...scope, report: job.id })).toHaveLength(1)
  expect(surfaceCandidates([job], { ...scope, report: newId() })).toEqual([])
})
