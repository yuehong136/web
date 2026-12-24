import { APIError } from '@/api/client'
import type { Receipt } from '@/api/creative-jobs'

export type Attempt = {
  kind: 'plan' | 'bake' | 'package' | 'takes'
  digest: string
  clip: string | null
  revision: string
}

export function ambiguous(error: unknown) {
  if (!(error instanceof APIError)) return true
  return (
    [0, 408, 502, 504].includes(error.status) ||
    (error.status >= 500 && !/^[a-z_]{1,40}$/.test(error.message))
  )
}

export function corresponding(jobs: Receipt[] | undefined, attempt: Attempt) {
  return jobs?.find(
    (j) =>
      j.attempt === attempt.digest &&
      j.revision_id === attempt.revision &&
      j.clip_id === attempt.clip &&
      (attempt.kind === 'bake'
        ? j.kind === 'package' && !!j.bake
        : attempt.kind === 'package'
          ? j.kind === 'package' && !!j.scenes
          : j.kind === 'plan' &&
            !!j.motion &&
            (attempt.kind === 'takes') === !!j.group),
  )
}
