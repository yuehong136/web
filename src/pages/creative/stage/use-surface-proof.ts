import { skipToken, useQuery } from '@tanstack/react-query'
import { matchesPerformance } from '@/api/creative-checksum'
import type { Receipt } from '@/api/creative-jobs'
import type { PerformanceTake } from '@/api/creative-performance'
import type { ContactProof } from '@/api/creative-stage'
import { useSession } from '@/pages/creative/session'
import type { Stage } from '@/pages/creative/stage/use-stage'

type Surface = { id: string; source: string; check: ContactProof }
type Scope = {
  id: string
  asset?: string
  build?: string
  accepted?: string
  report?: string
  frames: number
}

// Stay inside the session's branch. The job list runs newest first.
// Compare at most two distinct payloads, even during a long edit history.
export function surfaceCandidates(jobs: Receipt[] | undefined, scope: Scope) {
  const options: Surface[] = []
  if (!scope.asset || !scope.build) return options
  for (const job of jobs ?? []) {
    const b = job.bake
    const check = b?.steps.animate_scene?.receipt.prop_check
    if (
      (scope.report !== undefined && job.id !== scope.report) ||
      job.clip_id !== scope.id ||
      job.state !== 'complete' ||
      b?.stage !== 'complete' ||
      b.done !== scope.frames ||
      b.frames !== scope.frames ||
      b.mcp?.build !== scope.build ||
      b.mcp.asset !== scope.asset ||
      !check ||
      check.frames !== scope.frames ||
      (!scope.report && check.prop_visible === false)
    )
      continue
    if (
      !options.length ||
      (job.id === scope.accepted && b.source !== options[0].source)
    )
      options.push({ id: job.id, source: b.source, check })
    if (job.id === scope.accepted || !scope.accepted) break
  }
  return options
}

export async function verifiedSurface(
  take: PerformanceTake,
  sources: string[],
) {
  for (const source of sources) {
    if (await matchesPerformance(take, source)) return source
  }
  return null
}

export function useSurfaceProof(s: Stage, report?: string) {
  const { jobKey } = useSession()
  // LastRun already polls for this branch. Subscribe without starting another timer.
  const { data } = useQuery<Receipt[]>({ queryKey: jobKey, queryFn: skipToken })
  const candidates = surfaceCandidates(data, {
    id: s.id,
    report,
    asset: s.source?.asset,
    build: s.config?.build,
    accepted: s.subject.asset?.origin.source_id,
    frames: s.frames,
  })
  const sources = candidates.map((v) => v.source)
  // Key by the entire live take. An edit invalidates proof during this very render,
  // including when a previous digest is still being computed.
  const verified = useQuery({
    queryKey: [
      ...jobKey,
      'surface',
      s.id,
      sources,
      sources.length ? s.take : null,
    ],
    queryFn: sources.length
      ? () => verifiedSurface(s.take, sources)
      : skipToken,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  })
  return candidates.find((p) => p.source === verified.data)
}
