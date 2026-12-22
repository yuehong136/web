import { matchesPerformance } from '@/api/creative-checksum'
import type { Receipt } from '@/api/creative-jobs'
import type { Segment } from '@/pages/creative/timeline'
import { hasSourceRange } from '@/pages/creative/stage/curves'
import type { Label } from '@/pages/creative/common'

export const sceneKeys = {
  preflight: (owner: string, pid: string, revision: string, cut: Segment[]) =>
    [
      'creative',
      owner,
      pid,
      'package',
      revision,
      cut.map(({ asset, clip }) => [
        clip.id,
        clip.take_id,
        clip.in_frame,
        clip.frames,
        clip.performance,
        asset?.id,
        asset?.origin.motion,
      ]),
    ] as const,
  detail: (owner: string, pid: string, job?: Receipt) =>
    [
      'creative',
      owner,
      pid,
      'package-detail',
      job?.revision_id,
      job?.id,
      job?.sha256,
    ] as const,
  film: (owner: string, pid: string, job?: Receipt) =>
    [
      'creative',
      owner,
      pid,
      'film',
      job?.id,
      job?.scenes?.movie_sha256,
    ] as const,
}

export function checkedDelivery(
  job: Receipt,
  detail: Receipt,
  segments: Segment[],
) {
  const clips = detail.scene_checks
  if (
    job.id !== detail.id ||
    job.revision_id !== detail.revision_id ||
    job.sha256 !== detail.sha256 ||
    !detail.scenes ||
    job.scenes?.movie_sha256 !== detail.scenes.movie_sha256 ||
    !!job.scenes?.titled !== !!detail.scene_title ||
    (clips &&
      (clips.length !== segments.length ||
        clips.some((item, index) => {
          const { clip } = segments[index]
          return (
            item.clip !== clip.id ||
            item.source_frames !== clip.performance?.frames ||
            (!!item.picture &&
              item.picture !== 'conform' &&
              (clip.in_frame !== 0 || item.source_frames !== clip.frames))
          )
        })))
  )
    throw new Error('invalid_document')
  return { title: detail.scene_title, checks: clips }
}

export async function verifyShot({ asset, clip }: Segment) {
  const origin = asset?.origin
  if (
    !asset ||
    asset.kind !== 'video' ||
    origin?.kind !== 'performance' ||
    !origin.source_id ||
    !origin.motion ||
    !clip.take_id
  )
    return { issue: 'pgPackMissing' as const }
  if (
    !clip.performance ||
    !hasSourceRange(clip, asset) ||
    !(await matchesPerformance(clip.performance, origin.motion))
  )
    return { issue: 'pgPackOld' as const }
  return { id: origin.source_id }
}
export type Eligibility = Awaited<ReturnType<typeof verifyShot>>

export const packProgress = {
  queued: 'queued',
  running: 'running',
  interrupted: 'interrupted',
  failed: 'failed',
  cancelled: 'cancelled',
  extract: 'pgExtract',
  compose: 'pgUSD',
  restore: 'pgVariants',
  verify: 'pgMotionQA',
  assemble: 'pgAssemble',
  reopen: 'pgOpenQA',
  publish: 'pgPublish',
  complete: 'pgDelivered',
} as const satisfies Record<NonNullable<Receipt['scenes']>['stage'], Label>
