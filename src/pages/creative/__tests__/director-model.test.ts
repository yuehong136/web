import { describe, it, expect } from 'vitest'
import type {
  Mission,
  MissionDetail,
  ProjectBrief,
} from '@/api/creative-missions'
import { subjects } from '../direction'
import {
  assign,
  briefProblem,
  completedVariants,
  contextRows,
  decisionsFor,
  decorate,
  grant,
  initialScope,
  permitted,
  picked,
  restricted,
  roleOf,
} from '../director-model'
import { caps, library, rev } from './studio-fixtures'

const rows = decorate(rev, subjects(rev, caps, library))
const [a, b] = rows
const scope = initialScope(rows, rev, b.id, 'zh')
const brief: ProjectBrief = { scope, goal: '', model_id: null }
const knobs = { strength: 100, reverse: false, mirror: false }
describe('directing saved placements', () => {
  it('keeps two placements of one asset separate and in timeline order', () => {
    expect(a.asset?.id).toBe(b.asset?.id)
    const follow = { ...scope, previous_id: 'prior' }
    expect(assign(follow, a.id, 'edit')).toBe(follow)
    const next = assign(follow, a.id, 'reference')
    expect(next.previous_id).toBeNull()
    expect(next.targets).toEqual([b.id])
    expect(roleOf(next, a.id)).toBe('reference')
    expect(contextRows(rows, next)).toEqual(rows)
    expect(roleOf(assign(next, a.id, 'outside'), a.id)).toBe('outside')
    expect(scope.targets).toEqual([a.id, b.id])
    expect(briefProblem(brief, [], rows)).toBeUndefined()
  })
  it('requires opt-in for frames and prevents edits to locked or long placements', () => {
    expect(briefProblem(brief, [], [{ ...a, locked: true }, b])).toBe(
      'placement_locked',
    )
    expect(
      briefProblem(
        { ...brief, scope: assign(scope, a.id, 'reference') },
        [],
        [{ ...a, locked: true }, b],
      ),
    ).toBeUndefined()
    expect(restricted({ ...a, length: 289 }, null)).toBe('daLong')
    expect(restricted({ ...a, length: 3 }, null)).toBeUndefined()
    expect(restricted({ ...a, length: 2 }, null)).toBe('daShort')
    expect(
      briefProblem(
        { ...brief, scope: { ...scope, fields: ['frames'] } },
        [],
        rows,
      ),
    ).toBe('mission_frames')
  })
  it('an explicit skip stays skipped across a new receipt read', () => {
    const beat = {
      target_id: a.id,
      source: 'push',
      controls: knobs,
      value: '',
      reason: 'Open',
    }
    const m = {
      proposal: { beats: [beat, { ...beat, target_id: b.id, source: null }] },
    } as Mission
    expect(decisionsFor(m, {})).toEqual([
      { target_id: a.id, controls: knobs, value: '', source: 'push' },
    ])
    expect(decisionsFor(m, { [a.id]: null })).toEqual([])
  })
  it('never defaults to selecting a candidate or keeps a missing variant', () => {
    const d = {
      mission: { steps: [{ shoot_id: 's' }] },
      shoots: [
        {
          id: 's',
          items: [{ state: 'failed' }, { state: 'complete', asset_id: 'a' }],
        },
      ],
    } as unknown as MissionDetail
    expect(completedVariants(d, 's')).toEqual([1])
    expect(picked(d, {})).toEqual([])
    expect(picked(d, { s: { include: true, variant: 0 } })).toEqual([])
    expect(picked(d, { s: { include: true, variant: 1 } })).toEqual([
      { shoot_id: 's', variant: 1 },
    ])
  })
  it('keeps price, prior-unknown and expiry gates separate and drops unneeded permissions', () => {
    const offer = {
      proof: 'opaque',
      expires: 50,
      budget: {
        calls: 2,
        usd_micros: 123,
        cny_micros: 0,
        unpriced: 1,
        previous: true,
        metered: true,
        unknown: false,
      },
    }
    const all = {
      accept_metered: true,
      accept_unknown: true,
      acknowledge_previous: true,
    }
    expect(permitted(offer, all, 49000)).toBe(true)
    expect(
      permitted(offer, { ...all, acknowledge_previous: false }, 49000),
    ).toBe(false)
    expect(permitted(offer, all, 50000)).toBe(false)
    expect(grant(offer, all)).toEqual({
      ...all,
      accept_unknown: false,
      proof: 'opaque',
      calls: 2,
      usd_micros: 123,
      cny_micros: 0,
      unpriced: 1,
    })
  })
})
