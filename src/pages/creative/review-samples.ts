import { positions, type Checked, type Finding } from '@/api/creative-evidence'
import {
  working,
  type MissionDetail,
  type PlanOffer,
  type ProjectBrief,
  type Mission,
} from '@/api/creative-missions'
import type { Shoot } from '@/api/creative-shoots'
import type { Row } from './director-model'
import type { Examination } from './director-view'

export type Reviewed = { row: Row; take: Shoot; report: Checked }
export function inspectedRows(
  detail: MissionDetail | undefined,
  rows: Row[],
): Reviewed[] {
  if (!detail) return []
  const { mission: m, shoots } = detail
  if (m.kind !== 'batch' || working(m) || m.state === 'paused') return []
  const takes = new Map(shoots.map((t) => [t.id, t]))
  const links = new Map(
    m.steps
      .filter((s) => s.state === 'complete')
      .map((s) => [s.target_id, s.shoot_id]),
  )
  // The cut, not checkbox order, determines which frames are adjacent in the model input.
  return rows.flatMap((row) => {
    const take = takes.get(links.get(row.id) ?? '')
    if (
      !row.clip ||
      !take ||
      take.state !== 'complete' ||
      take.items.length !== 1
    )
      return []
    const { direction, track, action } = take.scope
    const report = take.items[0].inspection
    if (
      track !== 'v1' ||
      !['camera', 'edit', 'motion'].includes(action) ||
      direction.revision_id !== m.revision_id ||
      direction.target_id !== row.id ||
      direction.start !== 0 ||
      direction.end !== row.length ||
      report?.status !== 'checked' ||
      report.target_id !== row.id ||
      report.shoot_id !== take.id ||
      report.variant !== 0 ||
      report.asset_id !== take.items[0].asset_id
    )
      return []
    return [{ row, take, report }]
  })
}

export function repairable(m: Mission, { row, take, report }: Reviewed) {
  return (
    !m.scope.inspect_id &&
    take.scope.action === 'camera' &&
    !row.clip?.locked &&
    !row.clip?.script?.pins.some((p) => p.exception.trim()) &&
    report.frames === report.expected &&
    report.frames > 1 &&
    !report.flags.some((f) =>
      ['black', 'white', 'flat', 'flash', 'length'].includes(f.kind),
    )
  )
}

export function reviewBrief(
  m: Mission,
  exam: Examination,
  rows: Reviewed[],
): ProjectBrief | null {
  const targets = rows
    .filter((x) => exam.targets.includes(x.row.id))
    .map((x) => x.row.id)
  const reframe = exam.reframe ?? []
  if (
    new Set(reframe).size !== reframe.length ||
    reframe.some(
      (id) =>
        !targets.includes(id) ||
        !rows.some((r) => r.row.id === id && repairable(m, r)),
    ) ||
    !exam.goal.trim() ||
    !exam.model ||
    !targets.length ||
    targets.length > 3 ||
    targets.length !== exam.targets.length
  )
    return null
  return {
    model_id: exam.model,
    goal: exam.goal.trim(),
    scope: {
      revision_id: m.revision_id,
      inspect_id: m.id,
      ...(reframe.length
        ? { reframe: targets.filter((id) => reframe.includes(id)) }
        : {}),
      language: m.scope.language,
      targets,
      fields: exam.looks ? ['frames', 'looks'] : ['frames'],
      references: [],
      skills: [],
      image_id: null,
      video_id: null,
      previous_id: null,
    },
  }
}

type Source =
  | { type: 'source'; revision: string }
  | { type: 'candidate'; report: Checked }
  | { type: 'preview'; jpeg: string }
  | { type: 'citation'; sha256: string; missionId: string }
export type ReviewSample = {
  target: string
  image: number
  frame: number
  kind: 'vqOriginal' | 'vqFirst' | 'vqCenter' | 'vqLast' | 'vqAfter'
  source: Source
}
export type SampleRow = { row: Row; samples: ReviewSample[] }
function kind(i: number, total: number) {
  return i === 0
    ? 'vqOriginal'
    : total === 2
      ? 'vqAfter'
      : i === 1
        ? 'vqFirst'
        : i === total - 1
          ? 'vqLast'
          : 'vqCenter'
}
export function localRows(selected: Reviewed[], revision: string): SampleRow[] {
  let ordinal = 0
  return selected.map(({ row, report }) => {
    const sample = [
      Math.floor((row.length - 1) / 2),
      ...positions(report.frames),
    ]
    return {
      row,
      samples: sample.map((frame, i) => ({
        frame,
        image: ++ordinal,
        kind: kind(i, sample.length),
        target: row.id,
        source:
          i === 0
            ? { type: 'source', revision }
            : { type: 'candidate', report },
      })),
    }
  })
}
export function previewRows(rows: Row[], offer: PlanOffer): SampleRow[] {
  return offer.context.slots.map((slot, i) => {
    const row = rows[i]
    const sample = [
      { frame: slot.sampled_frame!, image: slot.image! },
      ...slot.evidence!,
    ]
    return {
      row,
      samples: sample.map(({ frame, image }, j) => ({
        frame,
        image,
        kind: kind(j, sample.length),
        target: row.id,
        source: { type: 'preview', jpeg: offer.stills[image - 1] },
      })),
    }
  })
}
export function citationRows(rows: Row[], m: Mission): SampleRow[] {
  return (m.proposal?.findings ?? []).flatMap((f) => {
    const row = rows.find((r) => r.id === f.target_id)
    if (!row) return []
    return [
      {
        row,
        samples: f.samples.map(({ frame, image, sha256 }, j) => ({
          frame,
          image,
          kind: kind(j, f.samples.length),
          target: row.id,
          source: { type: 'citation' as const, missionId: m.id, sha256 },
        })),
      },
    ]
  })
}

// Older receipts can contain optimistic comparisons without a second cited frame.
// Resolve evidence for display without mutating the saved assessment or its hashes.
export function pairedFinding(f: Finding, findings: Finding[]) {
  const source = f.evidence.includes(f.samples[0].image)
  const peer = findings.some(
    (other) =>
      other.target_id !== f.target_id &&
      other.samples.slice(1).some((s) => f.evidence.includes(s.image)),
  )
  const subject = source ? f.subject : 'unknown'
  const continuity = peer ? f.continuity : 'unknown'
  const grades = [subject, f.framing, continuity]
  const verdict: Finding['verdict'] = grades.includes('defect')
    ? 'defect'
    : grades.includes('watch')
      ? 'watch'
      : grades.includes('unknown')
        ? 'unknown'
        : 'clear'
  return { ...f, subject, continuity, verdict, source, peer } as const
}

export function reviewCounts(findings: Finding[]) {
  const rows = findings.map((f) => pairedFinding(f, findings))
  const columns = (['subject', 'framing', 'continuity'] as const).map((key) => {
    const clear = rows.filter((r) => r[key] === 'clear').length
    const missing = rows.filter((r) => r[key] === 'unknown').length
    const data = rows.map((r) => r[key])
    const grade: Finding['verdict'] = data.includes('defect')
      ? 'defect'
      : data.includes('watch')
        ? 'watch'
        : missing
          ? 'unknown'
          : 'clear'
    return { key, clear, missing, issues: rows.length - clear - missing, grade }
  })
  return {
    total: rows.length,
    columns,
    issues: columns.reduce((n, c) => n + c.issues, 0),
    missing: columns.reduce((n, c) => n + c.missing, 0),
  }
}
