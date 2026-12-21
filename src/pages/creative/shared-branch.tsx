import { lazy, Suspense } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, GitBranch, Users } from 'lucide-react'
import { teams, teamKeys, type Scope } from '@/api/creative-team'
import { APIError } from '@/api/client'
import { ROUTES } from '@/constants'
import { Button } from '@/components/ui/button'
import { useText, Problem } from './common'
import { SessionProvider } from './session'
import { Workspace } from './workspace'
import { roleName } from './team-panel'
import { statusOptions } from './use-team'
import styles from './team-panel.css?inline'

const Room = lazy(() =>
  import('./screening-desk').then((m) => ({ default: m.ScreeningDesk })),
)
export function BranchInbox({
  owner,
  standalone = false,
}: {
  owner: string
  standalone?: boolean
}) {
  const tx = useText()
  const inbox = useQuery({
    queryKey: teamKeys.inbox(owner),
    queryFn: ({ signal }) => teams.inbox(signal),
    staleTime: 15000,
    refetchInterval: (q) => (q.state.error ? false : 45000),
    gcTime: 0,
    retry: false,
  })
  const empty = standalone ? (
    <p className="text-fg-muted">
      {tx('disabled')} · {tx('tmNoShared')}
    </p>
  ) : null
  if (inbox.isError) {
    if (inbox.error instanceof APIError && inbox.error.status === 404)
      return empty
    return (
      <Problem reason={inbox.error}>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void inbox.refetch()}
        >
          {tx('retry')}
        </Button>
      </Problem>
    )
  }
  if (!inbox.data?.length)
    return standalone && inbox.isLoading ? (
      <output>{tx('loading')}</output>
    ) : (
      empty
    )
  return (
    <section className="tm-inbox">
      <style>{styles}</style>
      <h2>
        <Users />
        {tx('tmShared')}
      </h2>
      <div className="tm-grid">
        {inbox.data.map(({ project, branch, author, role }) => (
          <Link
            key={branch.id}
            to={
              ROUTES.CREATIVE +
              '/' +
              project.id +
              '?branch=' +
              branch.id +
              '&team=1'
            }
          >
            <strong>{project.title}</strong>
            <span>
              <GitBranch />
              <b>{branch.title}</b> · {tx('vLabel', { n: branch.head })}
            </span>
            <span>
              {tx(roleName[role])} · {tx('tmOwner', { name: author })}
              <ArrowRight />
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}
function SharedEditor({ scope }: { scope: Scope }) {
  const tx = useText()
  const cut = useQuery({
    queryKey: teamKeys.memberCut(scope),
    queryFn: ({ signal }) => teams.open(scope, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: 'always',
    structuralSharing: false,
  })
  if (cut.error)
    return (
      <Problem reason={cut.error}>
        <Button variant="outline" onClick={() => void cut.refetch()}>
          {tx('retry')}
        </Button>
      </Problem>
    )
  if (!cut.isFetchedAfterMount || !cut.data)
    return <output className="m-auto">{tx('loading')}</output>
  const { capabilities, ...snapshot } = cut.data
  if (!capabilities.enabled) return <p>{tx('tmUnavailable')}</p>
  return (
    <SessionProvider
      data={snapshot}
      caps={capabilities}
      space={{ ...scope, sharedBranch: scope.bid }}
      bid={scope.bid}
    >
      <Workspace />
    </SessionProvider>
  )
}
export function SharedBranch({
  scope,
  leave,
}: {
  scope: Scope
  leave: () => void
}) {
  const tx = useText()
  const state = useQuery(statusOptions(scope))
  const info = state.data
  const denied =
    state.error instanceof APIError &&
    [401, 403, 404].includes(state.error.status)
  if (denied || (!info && state.error) || info?.role === 'owner')
    return (
      <div className="cs-form m-auto">
        <p>{tx('tmUnavailable')}</p>
        <Button variant="outline" onClick={leave}>
          {tx('tmBack')}
        </Button>
        {!!state.error && (
          <Button variant="outline" onClick={() => void state.refetch()}>
            {tx('retry')}
          </Button>
        )}
      </div>
    )
  if (!info) return <output className="m-auto">{tx('loading')}</output>
  if (info.role === 'editor') return <SharedEditor scope={scope} />
  return (
    <Suspense fallback={<output className="m-auto">{tx('rvWaiting')}</output>}>
      <Room
        scope={scope}
        project={info.project}
        branch={info.branch}
        head={info.head}
        leave={leave}
      />
    </Suspense>
  )
}
