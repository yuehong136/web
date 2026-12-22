import { lazy, Suspense, useMemo, useState } from 'react'
import {
  useDefaultSecondaryNavigation,
  useRegisterSecondaryNavigation,
} from '@/components/layout/workbench-navigation'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, PanelsTopLeft } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  WorkbenchHeaderSlot,
  useWorkbenchHeader,
} from '@/components/layout/workbench-header'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/constants'
import { useAuthStore } from '@/stores/auth'
import { creative } from '@/api/creative'
import { studioId, type StudioCapabilities } from '@/api/creative-document'
import { keyOf, Problem, useText } from './common'
import type { Start } from './launch'
import { ProjectLibrary } from './project-library'
import { projectLink, requestedRender, ResolveProject } from './recent'
import { SessionProvider } from './session'
import { Workspace } from './workspace'
import { SharedBranch, BranchInbox } from './shared-branch'

const TransferLanding = lazy(() =>
  import('./skill-transfer-landing').then((m) => ({
    default: m.TransferLanding,
  })),
)

function Project({
  owner,
  pid,
  bid,
  initialMission,
  start,
  caps,
}: {
  owner: string
  pid: string
  bid: string
  initialMission?: string
  start?: Start
  caps: StudioCapabilities
}) {
  const tx = useText()
  const [params] = useSearchParams()
  const [incoming, accept] = useState<Start>()
  const data = useQuery({
    queryKey: keyOf(owner, pid, bid),
    queryFn: ({ signal }) => creative.open(pid, bid, signal),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: 'always',
    structuralSharing: false,
  })
  if (data.error)
    return (
      <Problem reason={data.error}>
        <Button variant="outline" onClick={() => void data.refetch()}>
          {tx('retry')}
        </Button>
      </Problem>
    )
  if (!data.isFetchedAfterMount || !data.data)
    return <output className="m-auto">{tx('loading')}</output>
  if (params.has('transfer') && !incoming)
    return (
      <Suspense fallback={<output className="m-auto">{tx('loading')}</output>}>
        <TransferLanding
          owner={owner}
          data={data.data}
          caps={caps}
          accept={accept}
        />
      </Suspense>
    )
  return (
    <SessionProvider
      key={data.data.revision.branch_id}
      space={{ owner, pid }}
      bid={bid}
      data={data.data}
      caps={caps}
      start={incoming ?? start}
    >
      <Workspace initialMission={initialMission} />
    </SessionProvider>
  )
}

function Studio({ owner }: { owner: string }) {
  const { projectId: pid } = useParams()
  const [params] = useSearchParams()
  const bid = params.get('branch')
  const version = requestedRender(params)
  // A project has its own media, sequence and inspector rails. Keep tools
  // in the shell flyout without changing the user's global sidebar preference.
  const tools = useDefaultSecondaryNavigation().tools
  useRegisterSecondaryNavigation(
    useMemo(
      () => (pid ? { ...tools, hasSecondaryContent: false } : null),
      [pid, tools],
    ),
  )
  const { bindRoot, placement, target } = useWorkbenchHeader('title')
  const tx = useText()
  const navigate = useNavigate()
  const [initial, setInitial] = useState<Start>()
  const caps = useQuery({
    queryKey: ['creative', owner, 'capabilities'],
    queryFn: ({ signal }) => creative.capabilities(signal),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  const title = (
    <h1 className="flex items-center gap-space-sm text-base font-semibold">
      {pid ? (
        <Link
          to={ROUTES.CREATIVE}
          className="flex items-center gap-space-sm rounded-radius-sm focus-ring"
          aria-label={tx('projects')}
        >
          <ArrowLeft className="size-icon-sm" />
          {tx('brand')}
        </Link>
      ) : (
        <>
          <PanelsTopLeft className="size-icon-md" />
          {tx('brand')}
        </>
      )}
    </h1>
  )
  return (
    <div className="cs-root" ref={bindRoot}>
      <WorkbenchHeaderSlot
        placement={placement}
        target={target}
        inline={<div className="px-space-lg py-space-sm">{title}</div>}
      >
        {title}
      </WorkbenchHeaderSlot>
      {pid && bid && params.get('team') === '1' ? (
        <SharedBranch
          key={'team:' + pid + ':' + bid + ':' + (params.get('review') ?? '')}
          scope={{ owner, pid, bid }}
          review={params.get('review') ?? undefined}
          leave={() => void navigate(ROUTES.CREATIVE)}
        />
      ) : caps.isError ? (
        <Problem reason={caps.error}>
          <Button variant="outline" onClick={() => void caps.refetch()}>
            {tx('retry')}
          </Button>
        </Problem>
      ) : !caps.data ? (
        <output className="m-auto">{tx('loading')}</output>
      ) : !caps.data.enabled ? (
        <div className="cs-library">
          <div className="cs-library-body">
            {caps.data.shared_inbox ? (
              <BranchInbox owner={owner} standalone />
            ) : (
              <p className="text-fg-muted">{tx('disabled')}</p>
            )}
          </div>
        </div>
      ) : pid && !bid ? (
        <ResolveProject owner={owner} pid={pid} />
      ) : pid &&
        bid &&
        version &&
        !(caps.data.skill_render && caps.data.media) ? (
        <Problem reason="skill_render_disabled">
          <Link replace to={projectLink(pid, bid)}>
            {tx('xrBoard')}
          </Link>
        </Problem>
      ) : pid && bid ? (
        <Project
          key={pid + ':' + bid}
          initialMission={
            caps.data.director && caps.data.media
              ? studioId.safeParse(params.get('mission')).data
              : undefined
          }
          bid={bid}
          owner={owner}
          pid={pid}
          caps={caps.data}
          start={
            version ||
            (params.get('view') === 'board' &&
              !params.has('mission') &&
              !params.has('stage'))
              ? { mode: 'board', pid, branch: bid, goal: '' }
              : initial?.pid === pid && initial.branch === bid
                ? initial
                : undefined
          }
        />
      ) : (
        <ProjectLibrary
          owner={owner}
          caps={caps.data}
          enter={(s) => {
            setInitial(s)
            void navigate(
              projectLink(s.pid, s.branch) +
                (s.mode === 'stage' && s.branch ? '&stage=3d' : ''),
            )
          }}
        />
      )}
    </div>
  )
}
export function CreativePage() {
  const user = useAuthStore((s) => s.user?.id)
  const tenant = useAuthStore((s) => s.tenant?.id)
  const owner = [tenant, user].join('/')
  return <Studio owner={owner} key={owner} />
}
