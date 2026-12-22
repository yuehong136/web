import { useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { APIError } from '@/api/client'
import { studioSkills } from '@/api/creative-skills'
import type { Snapshot, StudioCapabilities } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import { Problem, useText } from './common'
import { requestedSkill } from './use-transfer-address'
import { transferStart } from './skill-transfer'
import { skillKeys } from './use-skills'
import type { Start } from './launch'
import { projectLink } from './recent'

// Resolve against the new tab's own freshly loaded revision and account. Neither
// route parameters nor the originating tab grant access or start a trial.
export function TransferLanding({
  owner,
  data,
  caps,
  accept,
}: {
  owner: string
  data: Snapshot
  caps: StudioCapabilities
  accept: (start: Start) => void
}) {
  const tx = useText()
  const [params] = useSearchParams()
  const intent = useMemo(() => requestedSkill(params), [params])
  const issue =
    !intent || !caps.skills || !caps.shoots || !caps.media
      ? 'transfer_invalid'
      : data.revision.id !== intent.base
        ? 'transfer_outdated'
        : undefined
  const lookup = useQuery({
    queryKey: [
      ...skillKeys.root(owner),
      'transfer',
      intent?.series,
      intent?.edition,
    ],
    enabled: !issue,
    queryFn: ({ signal }) =>
      studioSkills.transferable(intent!.series, intent!.edition, signal),
    refetchOnMount: 'always',
    retry: false,
    gcTime: 0,
  })
  const waiting =
    !issue &&
    !lookup.error &&
    (!lookup.isFetchedAfterMount || lookup.isFetching)
  const start = useMemo(
    () =>
      !issue && !waiting && intent && lookup.data && !lookup.error
        ? transferStart(data, caps, intent, lookup.data)
        : undefined,
    [issue, waiting, intent, lookup.data, lookup.error, data, caps],
  )
  useEffect(() => {
    if (start) accept(start)
  }, [accept, start])
  if (waiting || start)
    return <output className="m-auto">{tx('loading')}</output>
  const retry =
    !issue &&
    lookup.error &&
    (!(lookup.error instanceof APIError) ||
      !lookup.error.status ||
      lookup.error.status >= 500 ||
      [408, 429].includes(lookup.error.status))
  return (
    <section className="cs-form m-auto max-w-md p-space-lg">
      <h2 className="text-base font-semibold" dir="auto">
        {tx('xpDestination', {
          name: data.project.title,
          n: data.revision.number,
        })}
      </h2>
      <Problem reason={issue ?? lookup.error ?? 'transfer_unavailable'} />
      <div className="cs-line">
        <Button asChild>
          <Link
            replace
            to={projectLink(data.project.id, data.revision.branch_id)}
          >
            <ArrowLeft />
            {tx('returnCut')}
          </Link>
        </Button>
        {retry && (
          <Button
            variant="outline"
            disabled={lookup.isFetching}
            onClick={() => void lookup.refetch()}
          >
            {tx('retry')}
          </Button>
        )}
      </div>
    </section>
  )
}
