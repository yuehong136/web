import { describe, it, expect } from 'vitest'
import type { MissionScope } from '@/api/creative-missions'
import type { ContinuityIndex } from '@/api/creative-continuity'
import { subjects } from '../direction'
import { decorate, initialScope, briefProblem } from '../director-model'
import {
  sceneIndex,
  choose,
  fillRange,
  withSamples,
  filterSeats,
  sampleSelection,
  linkedScenes,
} from '../sequence-model'
import { caps, library, rev } from './studio-fixtures'

function reel() {
  const copy = structuredClone(rev)
  const { document: doc } = copy
  const n = 40
  const scene = (i: number) => 'scene' + i
  doc.clips = Array.from({ length: n }, (_, i) => ({
    ...doc.clips[i % 2],
    id: 'clip' + i,
    locked: i === 6,
    script: { scene_id: scene(i), lines: [], pins: [] },
  }))
  doc.book = {
    episodes: [
      {
        id: 'e',
        title: 'Sail',
        scenes: Array.from({ length: n }, (_, i) => ({
          id: scene(i),
          title: 'Quay ' + i,
          note: '',
        })),
      },
    ],
    roles: [
      {
        id: 'prop',
        kind: 'prop',
        versions: ['Gold', 'Red'].map((name) => ({
          name,
          id: name,
          note: '',
          asset_id: null,
        })),
      },
    ],
    cameras: [],
  }
  const rows = decorate(copy, subjects(copy, caps, library))
  const index: ContinuityIndex = {
    revision_id: copy.id,
    blocks: doc.clips.map((c) => (c.locked ? 'locked' : null)),
    groups: doc.clips.map((c, i) => ({
      index: i,
      stop: i + 1,
      start: i * c.frames,
      end: (i + 1) * c.frames,
      id: scene(i),
      scripted: true,
    })),
    threads: [
      {
        role_id: 'prop',
        uses: [
          {
            index: 2,
            scene: 2,
            status: 'stale',
            version: 'Gold',
            change: false,
            gap: 0,
          },
          {
            index: 30,
            scene: 30,
            status: 'exception',
            version: 'Gold',
            change: false,
            gap: 27,
          },
        ],
      },
    ],
  }
  const map = sceneIndex(doc, index, rows)
  const scope: MissionScope = {
    ...initialScope(rows, copy, '', 'zh'),
    arc: { pace: 'rise', auto_trial: true, samples: [] },
  }
  return { map, scope, doc, rows }
}

describe('the director works on placements across the full cut', () => {
  it('honors empty, stale and locked placements and keeps exceptions in the next window', () => {
    const { map, scope, doc } = reel()
    const first = fillRange(scope, map, 0)
    expect(first.targets).toHaveLength(18)
    expect(first.targets).not.toContain('clip2')
    expect(first.targets).not.toContain('clip6')
    expect(choose(first, map, [map.items[6]], 'reference')).toBeUndefined()
    expect(choose(scope, map, [map.items[6]], 'edit')).toBeUndefined()
    expect(choose(scope, map, [map.items[6]], 'reference')?.references).toEqual(
      ['clip6'],
    )
    const next = fillRange(first, map, 20, 18, first.targets.at(-1), 19)
    expect(next.references).toEqual(['clip19'])
    expect(next.targets).toContain('clip30')
    expect(next.targets).toHaveLength(17)
    expect(linkedScenes(doc, next).map((s) => s.scene)).toEqual(
      Array.from({ length: 18 }, (_, i) => 19 + i),
    )
  })
  it('samples only named shots and discards opted-out samples and their prior link', () => {
    const { map, scope, rows } = reel()
    const range = fillRange(scope, map, 0)
    const ids = sampleSelection(range, map)
    expect(ids).toHaveLength(8)
    expect([ids[0], ids.at(-1)]).toEqual(['clip0', 'clip19'])
    const selected = withSamples(range, ids)
    expect(
      briefProblem(
        { model_id: 'm', goal: 'Move', scope: selected },
        [
          {
            id: 'm',
            name: 'Planner',
            provider: 'P',
            instance: 'I',
            vision: true,
            routes: ['ideas'],
          },
        ],
        rows,
      ),
    ).toBeUndefined()
    const prior = { ...selected, previous_id: 'prior' }
    const changed = choose(prior, map, [map.items[0]], 'outside')!
    expect(changed.arc?.samples).toEqual(ids.slice(1))
    expect(changed.previous_id).toBeNull()
    expect(withSamples(changed, []).fields).not.toContain('frames')
    expect(prior.arc?.samples).toHaveLength(8)
  })
  it('filters across empty intervals by episode, old look and place', () => {
    const { map, scope } = reel()
    expect(
      filterSeats(map, 'all', scope, 'sail', map.cast[0]).map((x) => x.index),
    ).toEqual([2, 30])
    expect(
      filterSeats(map, 'flagged', scope, 'Gold').map((c) => c.index),
    ).toEqual([2])
    expect(filterSeats(map, 'all', scope, 'Quay 38')[0].index).toBe(38)
  })
})
