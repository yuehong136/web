import { useState } from 'react'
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
import type { StudioCapabilities } from '@/api/creative-document'
import { keyOf, Problem, useText } from './common'
import type { Start } from './launch'
import { ProjectLibrary } from './project-library'
import { SessionProvider } from './session'
import { Workspace } from './workspace'

function Project({
  owner,
  pid,
  start,
  caps,
}: {
  owner: string
  pid: string
  start?: Start
  caps: StudioCapabilities
}) {
  const [params] = useSearchParams()
  const bid = params.get('branch') || undefined
  const tx = useText()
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
  return (
    <SessionProvider
      key={data.data.revision.branch_id}
      space={{ owner, pid }}
      bid={bid}
      data={data.data}
      caps={caps}
      start={start}
    >
      <Workspace />
    </SessionProvider>
  )
}

function Studio({ owner }: { owner: string }) {
  const { projectId: pid } = useParams()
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
      {caps.isError ? (
        <Problem reason={caps.error}>
          <Button variant="outline" onClick={() => void caps.refetch()}>
            {tx('retry')}
          </Button>
        </Problem>
      ) : !caps.data ? (
        <output className="m-auto">{tx('loading')}</output>
      ) : !caps.data.enabled ? (
        <div className="m-auto text-fg-muted">{tx('disabled')}</div>
      ) : pid ? (
        <Project
          key={pid}
          owner={owner}
          pid={pid}
          caps={caps.data}
          start={initial?.pid === pid ? initial : undefined}
        />
      ) : (
        <ProjectLibrary
          owner={owner}
          caps={caps.data}
          enter={(s) => {
            setInitial(s)
            void navigate(ROUTES.CREATIVE + '/' + s.pid)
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
