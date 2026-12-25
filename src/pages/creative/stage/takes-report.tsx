import { useEffect, useMemo, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  Check,
  Clapperboard,
  Loader,
  LocateFixed,
  Play,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import { matchesPerformance } from '@/api/creative-checksum'
import { pending, type Receipt } from '@/api/creative-jobs'
import type { PerformanceTake } from '@/api/creative-performance'
import { isAnswered, sides, type Side } from '@/api/creative-takes'
import { Button } from '@/components/ui/button'
import { dateTime, Problem, useText } from '@/pages/creative/common'
import { useRequest } from '@/pages/creative/receipts'
import { useSession } from '@/pages/creative/session'
import { laneName, unit } from '@/pages/creative/stage/axes'
import { clipTake } from '@/pages/creative/stage/curves'
import { verifyDirection } from '@/pages/creative/stage/direction'
import { landed } from '@/pages/creative/stage/motion-ops'
import { StashCandidate } from '@/pages/creative/stage/motion-shelf'
import {
  answered,
  contrast,
  takeTitle,
  type Pair,
} from '@/pages/creative/stage/takes'
import type { Decision, Stage } from '@/pages/creative/stage/use-stage'
import './takes.css'

const phases = {
  waiting: 'pgTakeQueued',
  sampling: 'pgSampling',
  retarget: 'pgMapping',
} as const

// The shot may already hold one of the takes, saved or not.
function useHeld(current: PerformanceTake, pair: Pair) {
  const [found, note] = useState<{ take: PerformanceTake; key: string }>()
  const key = sides
    .map((k) => pair.jobs[k]?.directive?.approval ?? '')
    .join(' ')
  useEffect(() => {
    let stopped = false
    const approvals = key.split(' ')
    void Promise.all(
      approvals.map((v) => !!v && matchesPerformance(current, v)),
    ).then((same) => {
      const at = same.indexOf(true)
      if (!stopped)
        note(at < 0 ? undefined : { take: current, key: approvals[at] })
    })
    return () => {
      stopped = true
    }
  }, [current, key])
  return found?.take === current
    ? sides.find((k) => pair.jobs[k]?.directive?.approval === found.key)
    : undefined
}

export function TakesReport({
  s,
  pair,
  again,
}: {
  s: Stage
  pair: Pair
  again: () => void
}) {
  const tx = useText()
  const { data } = useSession()
  const choose = useRequest()
  const duo = s.duo?.group === pair.id ? s.duo : null
  const group = pair.lead?.group
  const { chosen } = pair
  const held = useHeld(s.current, pair)
  const inCut = !!chosen && held === chosen.group?.key
  const version = data.history.find((r) => r.id === pair.lead?.revision_id)
  const open = pair.lead?.revision_id === data.revision.id && !s.locked
  const ready = sides.filter((k) => pair.jobs[k]?.state === 'complete')
  const shown = ready.every((k) => duo?.takes[k]?.job.id === pair.jobs[k]?.id)
  const A = duo?.takes.A?.draft,
    B = duo?.takes.B?.draft
  const gaps = useMemo(() => (A && B ? contrast(A, B) : []), [A, B])
  const verified = async (job: Receipt): Promise<Decision> => {
    // With one take already in the cut, the other still builds on the saved shot.
    const prior = data.revision.document.clips.find((c) => c.id === s.id)
    const source =
      (held && prior && clipTake(prior, s.subject.asset)) ?? s.current
    const draft = await verifyDirection(job, source, s.id, data.revision.id)
    if (!draft) throw new Error('performance_changed')
    return { id: s.id, job, basis: s.current, draft }
  }
  const enter = useMutation({
    mutationFn: async () => {
      const takes: Partial<Record<Side, Decision>> = {}
      for (const k of ready) takes[k] = await verified(pair.jobs[k]!)
      return takes
    },
    retry: false,
    gcTime: 0,
    onSuccess: (takes) => {
      s.compareTakes(pair.id, takes)
      const [first] =
        takes.A && takes.B ? contrast(takes.A.draft, takes.B.draft, 1) : []
      if (first) {
        s.seek(first.frame)
        s.track(first.lane)
      }
    },
  })
  const finish = useMutation({
    mutationFn: async ({ job }: { job: Receipt; render: boolean }) =>
      verified(job),
    retry: false,
    gcTime: 0,
    onSuccess: (take, { render }) => {
      if (!render) s.apply(take.draft)
      else {
        s.preview(take)
        s.choose(null)
      }
    },
  })
  const failure = [enter.error, finish.error].some(Boolean)
    ? 'performance_changed'
    : choose.error
  const whole = !pair.lead || answered(pair)
  // Both takes stand on the same steps, so either one tells when they end.
  const floor = ready.map((k) => pair.jobs[k]?.motion?.patch?.contacts?.floor)
  const down = landed(floor.find(Boolean))
  return (
    <>
      <div>
        <div className="pg-row">
          <strong>{tx('pgTakes')}</strong>
        </div>
        <p className="pg-help">
          {[
            pair.lead && dateTime(pair.lead.created_at),
            version && tx('vLabel', { n: version.number }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {pair.lead?.model && (whole || pair.lead.tokens !== null) && (
          <Spent job={pair.lead} />
        )}
      </div>
      <p className="pg-help">
        {tx(
          group?.feet.origin === 'source'
            ? 'pgTakesFixedSource'
            : 'pgTakesFixedNew',
        )}
        {down !== undefined && ' ' + tx('pgTakesStops', { n: down })}
      </p>
      {held && (
        <output className="pg-flag">
          <Check className="size-icon-xs" />
          {tx('pgTakeFrom', {
            name: takeTitle(pair.jobs[held]!),
          })}
        </output>
      )}
      {open && !held && !!ready.length && !shown && (
        <Button
          size="sm"
          variant={chosen ? 'outline' : 'default'}
          loading={enter.isPending}
          onClick={() => enter.mutate()}
        >
          <Play />
          {ready.length === 2
            ? tx('pgTakesEnter')
            : tx('pgTakesEnterOne', { side: ready[0] })}
        </Button>
      )}
      {!whole && <Unanswered job={pair.lead!} open={open} again={again} />}
      {(whole ? sides : []).map((k) => (
        <Version
          key={k}
          s={s}
          side={k}
          job={pair.jobs[k]}
          open={open}
          kept={!!chosen && chosen.id === pair.jobs[k]?.id}
          rival={!!chosen}
          draft={duo?.takes[k]?.draft}
          waiting={choose.isPending || finish.isPending}
          keep={(job) =>
            choose.mutate({
              job,
              action: 'choose',
              previous: group?.choice?.job_id ?? null,
            })
          }
        />
      ))}
      <Problem reason={failure} />
      {open && chosen && !inCut && (
        <div className="pg-stack">
          <Button
            size="sm"
            loading={finish.isPending}
            disabled={choose.isPending}
            onClick={() => finish.mutate({ job: chosen, render: false })}
          >
            <Check />
            {tx('pgTakeAdopt', {
              name: takeTitle(chosen),
            })}
          </Button>
          {!held && (
            <Button
              size="sm"
              variant="outline"
              disabled={choose.isPending || finish.isPending}
              onClick={() => finish.mutate({ job: chosen, render: true })}
            >
              <Clapperboard />
              {tx('pgTakeRender')}
            </Button>
          )}
        </div>
      )}
      {!inCut && whole && (
        <p className="pg-help">
          {tx(
            !open
              ? 'pgTakesClosed'
              : chosen
                ? 'pgDecide'
                : ready.length
                  ? 'pgTakesPick'
                  : 'pgTakesWait',
          )}
        </p>
      )}
      {!!gaps.length && (
        <div className="pg-deltas">
          <strong>{tx('pgTakesGap')}</strong>
          {gaps.map(({ lane, frame, most }) => (
            <button
              key={lane}
              type="button"
              className="pg-row"
              aria-pressed={s.lane === lane}
              onClick={() => {
                s.pause()
                s.track(lane)
                s.seek(frame)
              }}
            >
              <LocateFixed className="size-icon-xs" />
              <span>{tx(laneName(lane))}</span>
              <span className="pg-push" />
              <code>
                {Math.round(most) + unit(lane)} · {tx('pgTakesAt', { frame })}
              </code>
            </button>
          ))}
        </div>
      )}
      {A && B && !gaps.length && (
        <p className="pg-help">{tx('pgTakesAlike')}</p>
      )}
    </>
  )
}

// One call paid for both takes, so it is stated once. A call that was never sent is not.
function Spent({ job }: { job: Receipt }) {
  const tx = useText()
  return (
    <p className="pg-help">
      {[
        tx('pgTakesUsed', { model: job.model! }),
        job.tokens === null ? null : tx('usage', { n: job.tokens }),
        job.cost_usd === null
          ? null
          : tx('costValue', { n: job.cost_usd.toFixed(6) }),
      ]
        .filter(Boolean)
        .join(' · ')}
    </p>
  )
}

// Neither take exists yet, or ever will. They wait, stop and fail as one.
function Unanswered({
  job,
  open,
  again,
}: {
  job: Receipt
  open: boolean
  again: () => void
}) {
  const tx = useText()
  const change = useRequest()
  const busy = pending(job)
  const waits = job.state === 'queued'
  return (
    <section className="pg-take" aria-label={tx('pgTakes')}>
      <output className="pg-row">
        {busy && <Loader className="animate-spin" />}
        <strong>
          {tx(waits ? 'pgAskWaits' : busy ? 'pgAskRuns' : job.state)}
        </strong>
      </output>
      <p className="pg-help">
        {tx(
          waits
            ? 'pgAskWaitsHelp'
            : busy
              ? 'pgAskRunsHelp'
              : job.state === 'cancelled'
                ? 'pgAskCancelled'
                : 'pgAskNone',
        )}
      </p>
      <Problem
        reason={
          change.error ??
          job.error ??
          (job.state === 'interrupted' ? 'dispatch_unknown' : null)
        }
      />
      <div className="pg-row pg-offer">
        {waits && (
          <Button
            size="sm"
            variant="outline"
            loading={change.isPending}
            onClick={() => change.mutate({ job, action: 'cancel' })}
          >
            {tx('cancel')}
          </Button>
        )}
        {open && !busy && (
          <Button size="sm" variant="outline" onClick={again}>
            <Sparkles />
            {tx('pgAskAgain')}
          </Button>
        )}
      </div>
    </section>
  )
}

function Version({
  s,
  side,
  job,
  open,
  kept,
  rival,
  draft,
  waiting,
  keep,
}: {
  s: Stage
  side: Side
  job: Receipt | undefined
  open: boolean
  kept: boolean
  rival: boolean
  draft: PerformanceTake | undefined
  waiting: boolean
  keep: (job: Receipt) => void
}) {
  const tx = useText()
  const change = useRequest()
  if (!job)
    return (
      <section className="pg-take">
        <div className="pg-row">
          <b>{side}</b>
          <output>{tx('pgAwaitRequest')}</output>
        </div>
      </section>
    )
  const label = isAnswered(job.group!) ? job.group!.label : undefined
  const busy = pending(job)
  const paused = job.state === 'interrupted'
  const sampled = job.motion?.intent === 'locomotion'
  return (
    <section className="pg-take" data-kept={kept} aria-label={takeTitle(job)}>
      <div className="pg-row">
        <b>{side}</b>
        <strong className="pg-ellip">{label}</strong>
        <span className="pg-push" />
        <output className="pg-row">
          {busy && <Loader className="animate-spin" />}
          {kept && <Check />}
          {tx(kept ? 'pgTakeKept' : paused ? 'pgTakePaused' : job.state)}
        </output>
      </div>
      {job.motion?.patch && <p className="pg-help">{job.motion.patch.note}</p>}
      {busy && job.motion_phase && (
        <p className="pg-help">{tx(phases[job.motion_phase])}</p>
      )}
      {paused && (
        <p className="pg-help">
          {tx(sampled ? 'pgTakePausedWalk' : 'pgTakePausedHelp')}
        </p>
      )}
      <Problem
        reason={
          change.error ??
          (paused || job.state === 'cancelled' ? null : job.error)
        }
      />
      <div className="pg-row pg-offer">
        {open && job.state === 'complete' && !kept && (
          <Button
            size="sm"
            variant="outline"
            disabled={waiting}
            onClick={() => keep(job)}
          >
            <Check />
            {tx(rival ? 'pgTakeSwitch' : 'pgTakeKeep')}
          </Button>
        )}
        {busy && (
          <Button
            size="sm"
            variant="outline"
            loading={change.isPending}
            onClick={() => change.mutate({ job, action: 'cancel' })}
          >
            {tx('cancel')}
          </Button>
        )}
        {open && paused && (
          <Button
            size="sm"
            variant="outline"
            loading={change.isPending}
            onClick={() => change.mutate({ job, action: 'resume' })}
          >
            <RefreshCw />
            {tx('pgTakeResume')}
          </Button>
        )}
      </div>
      {draft && <StashCandidate s={s} take={draft} title={label ?? side} />}
    </section>
  )
}
