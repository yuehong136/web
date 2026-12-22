import { describe, expect, it } from 'vitest'
import type { Finding } from '@/api/creative-evidence'
import type { MissionDetail, PlanOffer, Mission } from '@/api/creative-missions'
import { subjects } from '../direction'
import { decorate } from '../director-model'
import {
  inspectedRows,
  pairedFinding,
  reviewCounts,
  localRows,
  reviewBrief,
  previewRows,
  citationRows,
} from '../review-samples'
import { caps, library, rev } from './studio-fixtures'

const rows = decorate(rev, subjects(rev, caps, library))
const [a, b] = rows
const selected = [b.id, a.id]
function setup(): MissionDetail {
  const shots = [b, a].map(({ id, length }) => ({
    id: 'shoot-' + id,
    state: 'complete',
    scope: {
      track: 'v1',
      action: 'camera',
      direction: { revision_id: rev.id, target_id: id, start: 0, end: length },
    },
    items: [
      {
        state: 'complete',
        asset_id: 'asset-' + id,
        inspection: {
          status: 'checked',
          target_id: id,
          shoot_id: 'shoot-' + id,
          variant: 0,
          asset_id: 'asset-' + id,
          frames: id === a.id ? 12 : 1,
        },
      },
    ],
  }))
  return {
    mission: {
      id: 'batch',
      state: 'complete',
      kind: 'batch',
      revision_id: rev.id,
      scope: { language: 'zh', skills: ['not-permitted'], fields: ['notes'] },
      steps: shots.map((s) => ({
        state: s.state,
        target_id: s.scope.direction.target_id,
        shoot_id: s.id,
      })),
    },
    shoots: shots,
  } as unknown as MissionDetail
}
describe('candidate review', () => {
  it('never inherits previous private fields, tools or model routes and preserves timeline order', () => {
    const d = setup()
    const choices = inspectedRows(d, rows)
    const exam = {
      goal: '   check  ',
      model: 'review',
      looks: false,
      targets: selected,
    }
    expect(reviewBrief(d.mission, exam, choices)).toEqual({
      goal: 'check',
      model_id: 'review',
      scope: {
        revision_id: rev.id,
        language: 'zh',
        inspect_id: 'batch',
        targets: [a.id, b.id],
        fields: ['frames'],
        references: [],
        skills: [],
        previous_id: null,
        image_id: null,
        video_id: null,
      },
    })
    expect(
      reviewBrief(d.mission, { ...exam, looks: true }, choices)?.scope.fields,
    ).toEqual(['frames', 'looks'])
    for (const change of [
      { model: null },
      { targets: [] },
      { goal: '  ' },
      { targets: [b.id, b.id] },
      { targets: [b.id, 'unknown'] },
    ]) {
      expect(reviewBrief(d.mission, { ...exam, ...change }, choices)).toBeNull()
    }
  })
  it('keeps per-shot permission independent from frame selection and blocks chained or protected takes', () => {
    const d = setup()
    const pair = inspectedRows(d, rows)
    for (const r of pair) {
      r.report.expected = r.report.frames
      r.report.flags = []
    }
    const exam = {
      goal: 'check',
      model: 'review',
      looks: false,
      targets: selected,
      reframe: [a.id],
    }
    expect(reviewBrief(d.mission, exam, pair)?.scope.reframe).toEqual([a.id])
    for (const change of [
      { reframe: [b.id] },
      { reframe: [a.id, a.id] },
      { targets: [b.id] },
      { reframe: ['third'] },
    ]) {
      expect(reviewBrief(d.mission, { ...exam, ...change }, pair)).toBeNull()
    }
    const prior = {
      ...d.mission,
      scope: { ...d.mission.scope, inspect_id: 'origin' },
    }
    expect(reviewBrief(prior, exam, pair)).toBeNull()
    const pending = pair[0].report
    pending.flags = [{ kind: 'black', at: 0, end: 1 }]
    expect(reviewBrief(d.mission, exam, pair)).toBeNull()
    expect(
      reviewBrief(d.mission, { ...exam, reframe: [] }, pair)?.scope.reframe,
    ).toBeUndefined()
  })

  it('only sends inspected, full-length single takes on the same placement and revision', () => {
    const staged = setup()
    staged.mission.state = 'running'
    expect(inspectedRows(staged, rows)).toEqual([])
    for (const tweak of [
      (d: MissionDetail) => d.shoots[0].scope.direction.end--,
      (d: MissionDetail) => d.shoots[0].scope.direction.start++,
      (d: MissionDetail) => (d.shoots[0].scope.direction.revision_id = 'other'),
      (d: MissionDetail) => d.shoots[0].items.push(d.shoots[0].items[0]),
      (d: MissionDetail) => (d.shoots[0].scope.action = 'frame' as const),
      (d: MissionDetail) => (d.shoots[0].items[0].asset_id = 'stale'),
      (d: MissionDetail) => (d.shoots[0].items[0].inspection = undefined),
      (d: MissionDetail) =>
        (d.shoots[0].items[0].inspection!.shoot_id = 'stale'),
      (d: MissionDetail) => (d.shoots[0].state = 'recoverable' as const),
    ]) {
      const d = setup()
      tweak(d)
      expect(inspectedRows(d, rows).map((x) => x.row.id)).toEqual([a.id])
    }
  })
  it('the sheet and the replay keep one-based ordinals and deduplicate one-frame candidates', () => {
    const local = localRows(inspectedRows(setup(), rows), rev.id)
    const describe = (list: typeof local) =>
      list.flatMap((x) =>
        x.samples.map((s) => [s.image, s.frame, s.kind, s.target]),
      )
    expect(describe(local)).toEqual([
      [1, Math.floor((a.length - 1) / 2), 'vqOriginal', a.id],
      [2, 0, 'vqFirst', a.id],
      [3, 5, 'vqCenter', a.id],
      [4, 11, 'vqLast', a.id],
      [5, Math.floor((b.length - 1) / 2), 'vqOriginal', b.id],
      [6, 0, 'vqAfter', b.id],
    ])
    const offer = {
      context: {
        slots: local.map(({ samples: [first, ...evidence] }) => ({
          sampled_frame: first.frame,
          image: first.image,
          evidence,
        })),
      },
      stills: ['a', 'b', 'c', 'd', 'e', 'f'],
    } as unknown as PlanOffer
    const receipt = {
      id: 'mission',
      proposal: {
        findings: local.map(({ samples, row }) => ({
          samples: samples.map((s) => ({ ...s, sha256: 'digest' + s.image })),
          target_id: row.id,
        })),
      },
    } as unknown as Mission
    const preview = previewRows([a, b], offer)
    const replay = citationRows([a, b], receipt)
    expect(describe(preview)).toEqual(describe(local))
    expect(describe(replay)).toEqual(describe(local))
    expect(preview[1].samples[0].source).toEqual({ type: 'preview', jpeg: 'e' })
    expect(replay[1].samples[0].source).toEqual({
      type: 'citation',
      missionId: 'mission',
      sha256: 'digest5',
    })
  })
})

it('requires both sides of every visual comparison even on an older completed report', () => {
  const original = {
    target_id: a.id,
    subject: 'clear',
    framing: 'clear',
    continuity: 'clear',
    verdict: 'clear',
    samples: [{ image: 1 }, { image: 2 }],
    evidence: [2],
  } as Finding
  const other = {
    ...original,
    target_id: b.id,
    samples: [{ image: 3 }, { image: 4 }],
  } as Finding
  const read = (...extra: number[]) =>
    pairedFinding({ ...original, evidence: [2, ...extra] }, [original, other])
  expect(read()).toMatchObject({
    subject: 'unknown',
    continuity: 'unknown',
    framing: 'clear',
    verdict: 'unknown',
  })
  expect(read(1, 3)).toMatchObject({
    subject: 'clear',
    continuity: 'unknown',
    verdict: 'unknown',
  })
  expect(read(1, 4)).toMatchObject({
    subject: 'clear',
    continuity: 'clear',
    verdict: 'clear',
  })
  const c = reviewCounts([
    original,
    { ...other, evidence: [4, 1, 2], framing: 'watch' },
  ])
  expect(c).toMatchObject({ total: 2, issues: 1, missing: 3 })
  expect(c.columns.map((col) => [col.key, col.clear, col.grade])).toEqual([
    ['subject', 0, 'unknown'],
    ['framing', 1, 'watch'],
    ['continuity', 1, 'unknown'],
  ])
  expect(original.verdict).toBe('clear')
})
