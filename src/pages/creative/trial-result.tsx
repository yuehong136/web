import { useRef } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Pause, RefreshCw, Square } from 'lucide-react'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { creative, newId } from '@/api/creative'
import { director } from '@/api/creative-director'
import { working, type MissionDetail } from '@/api/creative-missions'
import { Button, buttonVariants } from '@/components/ui/button'
import { DialogBody, DialogFooter } from '@/components/ui/dialog'
import { useSkillText } from '@/components/skill-use/model'
import { useText, Problem } from './common'
import { Poster } from './media'
import { stateLabel } from './director-model'
import { MissionMethods } from './director-methods'
import { projectLink } from './recent'
import type { Origin } from './trial-model'

function Frames({
  detail,
  owner,
  pid,
}: {
  detail: MissionDetail
  owner: string
  pid: string
}) {
  const tx = useSkillText(),
    text = useText()
  return (
    <div className="mu-stills">
      {detail.mission.steps.map((step, i) => {
        const shot = detail.shoots.find((s) => s.id === step.shoot_id)
        const id = shot?.items.find((i) => i.asset_id)?.asset_id
        const asset = detail.assets.find((a) => a.id === id)
        return (
          <figure key={step.shoot_id}>
            <div>
              {asset && <Poster asset={asset} space={{ owner, pid }} />}
            </div>
            <figcaption>
              {tx('clip', { n: i + 1 })} · {text(stateLabel(step.state))}
            </figcaption>
          </figure>
        )
      })}
    </div>
  )
}

export function TrialResult({
  origin,
  owner,
  close,
}: {
  origin: Origin
  owner: string
  close: () => void
}) {
  const { pid, bid, request } = origin
  const tx = useSkillText(),
    text = useText()
  const busy = useRef(false)
  const key = ['creative', owner, 'task-result', pid, bid, request]
  const status = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const id = await director.receipt(pid, bid, request, signal)
      if (!id) return null
      const plan = await director.detail(pid, id, signal, bid)
      const following = plan.mission.trial_id
      if (!following) return { plan, detail: plan }
      const detail = await director.detail(pid, following, signal, bid)
      if (
        detail.mission.parent_id !== id ||
        detail.mission.revision_id !== plan.mission.revision_id
      )
        throw new Error('mission_unavailable')
      return { plan, detail }
    },
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchInterval: (q) =>
      !q.state.error && q.state.data && working(q.state.data.detail.mission)
        ? 1250
        : false,
  })
  const latest = useQuery({
    queryKey: [...key, 'head'],
    queryFn: ({ signal }) => creative.open(pid, bid, signal),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: 'always',
  })
  const job = status.error ? null : status.data
  const detail = job?.detail,
    m = detail?.mission,
    plan = job?.plan.mission
  const control = useMutation({
    retry: false,
    gcTime: 0,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (action: 'pause' | 'stop') => {
      if (!m) return
      await director.control(pid, m, { action, epoch: m.epoch }, newId())
    },
    onSettled: async () => {
      await status.refetch()
      busy.current = false
    },
  })
  const change = (action: 'pause' | 'stop') => {
    if (busy.current) return
    busy.current = true
    control.mutate(action)
  }
  const rev = latest.data?.revision
  const canStop =
    m && ['queued', 'sending', 'running', 'pausing', 'paused'].includes(m.state)
  const canPause =
    m?.kind === 'batch' && ['queued', 'running'].includes(m.state)
  const result = projectLink(pid, bid) + (m ? '&mission=' + m.id : '')
  return (
    <>
      <DialogBody className="min-h-0 overflow-y-auto">
        <div className="mu-trial-stack">
          {status.isPending ? (
            <output>{tx('busy')}</output>
          ) : !job ? (
            <div role="alert">
              <p>{tx(status.error ? 'missing' : 'inFlight')}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={status.isFetching}
                onClick={() => void status.refetch()}
              >
                <RefreshCw />
                {tx('check')}
              </Button>
            </div>
          ) : null}
          {m && plan && detail && (
            <>
              <div className="mu-slab">
                <strong>
                  <bdi>{latest.data?.project.title}</bdi> ·{' '}
                  {text(stateLabel(m.state))}
                </strong>
                {plan.proposal?.title && (
                  <p dir="auto">{plan.proposal.title}</p>
                )}
                {plan.proposal?.overview && (
                  <p dir="auto">{plan.proposal.overview}</p>
                )}
                {plan.usage && (
                  <small>
                    {plan.model?.name} ·{' '}
                    {text('usage', { n: plan.usage.tokens ?? '—' })}{' '}
                    {plan.usage.cost_usd != null
                      ? ' · $' + plan.usage.cost_usd
                      : ''}
                  </small>
                )}
                {rev && rev.id !== m.revision_id && (
                  <small>{tx('changedCut', { n: rev.number })}</small>
                )}
                {m.kind === 'batch' && (
                  <output>
                    {tx('allDone', {
                      done: m.steps.filter((s) => s.state === 'complete')
                        .length,
                      count: m.steps.length,
                    })}
                  </output>
                )}
              </div>
              {m.kind === 'batch' && (
                <Frames owner={owner} pid={pid} detail={detail} />
              )}
              <Problem reason={m.error || control.error} />
              <MissionMethods m={plan} />
            </>
          )}
        </div>
      </DialogBody>
      <DialogFooter className="flex-wrap">
        {canPause && (
          <Button
            size="sm"
            type="button"
            variant="outline"
            disabled={control.isPending}
            onClick={() => change('pause')}
          >
            <Pause />
            {text('daPause')}
          </Button>
        )}
        {canStop && (
          <Button
            size="sm"
            type="button"
            variant="outline"
            disabled={control.isPending}
            onClick={() => change('stop')}
          >
            <Square />
            {text('daStop')}
          </Button>
        )}
        <Button size="sm" type="button" variant="ghost" onClick={close}>
          {tx('close')}
        </Button>
        <a
          className={buttonVariants({ size: 'sm' })}
          href={result}
          target="_blank"
          rel="noopener noreferrer"
          title={tx('newWindow')}
        >
          {tx('goStudio')}
          <ArrowUpRight aria-hidden />
        </a>
      </DialogFooter>
    </>
  )
}
