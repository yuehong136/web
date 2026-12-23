import { useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Clapperboard,
  Loader,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { pending, type Receipt } from '@/api/creative-jobs'
import { steps } from '@/api/creative-stage'
import { useJobs, useSession } from '@/pages/creative/session'
import { useRequest } from '@/pages/creative/receipts'
import { dateTime, Problem, Tool, useText } from '@/pages/creative/common'
import { Candidate } from '@/pages/creative/stage/decision'
import type { Stage } from '@/pages/creative/stage/use-stage'
import type { Submit } from '@/pages/creative/stage/use-submission'
import { RenderForm } from '@/pages/creative/stage/render-form'
import { SoleReport } from '@/pages/creative/stage/sole-report'
import { RenderOutput } from '@/pages/creative/stage/render-output'

import { labels, frameProgress } from '@/pages/creative/stage/job-progress'

function Trace({ job }: { job: Receipt }) {
  const tx = useText(),
    bake = job.bake
  const d = bake?.mcp ?? job.directive
  if (!d && !bake) return null
  const stats = bake?.steps.build_character?.receipt
  const glb = bake?.steps.export_scene?.receipt
  const art = bake?.steps.render_frames?.receipt
  const rows = [
    ['pgSkinBones', stats?.bones],
    ['pgVertices', stats?.vertices],
    ['pgElbow', bake?.steps.animate_scene?.receipt.elbow_vertices],
    ['pgErrors', stats?.weight_error?.toExponential(2)],
    ['pgSkinned', glb?.joints],
    ['pgAnimationTracks', glb?.channels],
    ['pgShotsOut', glb?.cameras],
    ['pgCached', art?.cached],
    ['pgPassCount', art?.passes?.length],
    ['pgCpuTime', art?.cpu_ms == null ? null : (art.cpu_ms / 1000).toFixed(1)],
  ] as const
  return (
    <details className="pg-details">
      <summary>{tx('pgReceipt')}</summary>
      <div className="pg-stack">
        <code>{job.id}</code>
        {d && (
          <>
            <div>
              Blender {d.engine} · MCP {d.protocol}
            </div>
            <div>
              {d.skill} v{d.version} · <code>{d.digest.slice(0, 12)}</code>
            </div>
            {d.considered.length > 1 && (
              <span>
                {tx('pgAssigned')} · {d.considered.join(' / ')}
              </span>
            )}
            <code>{d.calls.join(' → ')}</code>
          </>
        )}
        {bake && (
          <>
            <dl className="pg-proof">
              {rows.map(([k, v]) =>
                v == null ? null : (
                  <div key={k}>
                    <dt>{tx(k)}</dt>
                    <dd>{v}</dd>
                  </div>
                ),
              )}
            </dl>
            {steps.map((k) => {
              const lab = bake.steps[k]?.lab
              if (!lab) return null
              return (
                <div key={k}>
                  <strong>{tx(labels[k])}</strong>
                  <div>
                    Blender Lab · {lab.ref.slice(0, 8)} · {lab.protocol}
                  </div>
                  {k === 'render_frames' &&
                    art?.passes?.map((p, i) => (
                      <div key={p.done}>
                        {tx('pgPassDetails', {
                          i: i + 1,
                          n: p.produced,
                          end: p.done,
                          all: bake.frames,
                        })}
                      </div>
                    ))}
                  <code>
                    {(k === 'render_frames' && art?.passes
                      ? lab.calls.slice(0, 3)
                      : lab.calls
                    ).join(' → ')}
                    {k === 'render_frames' &&
                    art?.passes &&
                    art.passes.length > 1
                      ? ' × ' + art.passes.length
                      : ''}
                  </code>
                </div>
              )
            })}
            <p>
              SHA-256 · MP4
              <br />
              <code>{bake.movie_sha256}</code>
            </p>
            <p>
              SHA-256 · ZIP
              <br />
              <code>{job.sha256}</code>
            </p>
          </>
        )}
      </div>
    </details>
  )
}

function Report({ s, job }: { s: Stage; job: Receipt }) {
  const tx = useText(),
    req = useRequest(),
    b = job.bake,
    contacts = b?.steps.animate_scene?.receipt.prop_check
  const [ask, open] = useState(false)
  const { data } = useSession()
  const version = data.history.find((r) => r.id === job.revision_id)
  const phase = job.motion_phase
  const active = pending(job)
  const stop = () => req.mutate({ job, action: 'cancel' })
  const interrupted = job.state === 'interrupted'
  return (
    <>
      <div>
        <div className="pg-row">
          <strong>{tx(b ? 'pgOutput' : 'pgProposal')}</strong>
          <div className="pg-push" />
          <output className="pg-row">
            {active && <Loader className="size-icon-xs animate-spin" />}
            {tx(b && active ? labels[b.stage] : job.state)}
          </output>
        </div>
        <p className="pg-help">
          {dateTime(job.created_at)} ·{' '}
          {version
            ? tx('vLabel', { n: version.number })
            : job.revision_id.slice(0, 8)}
        </p>
      </div>
      {b && job.state !== 'complete' && (
        <div className="pg-progress">
          <progress
            value={frameProgress(b)}
            max={b.frames}
            aria-label={tx('pgRendering')}
          />
          <code>
            {tx('pgFramesDone', { n: b.frames, done: frameProgress(b) })}
          </code>
          {steps.map((k) => (
            <span className="pg-row" data-complete={!!b.steps[k]} key={k}>
              {b.steps[k] ? (
                <Check />
              ) : b.stage === k && active ? (
                <Loader className="animate-spin" />
              ) : (
                <span />
              )}
              {tx(labels[k])}
            </span>
          ))}
        </div>
      )}
      {active && phase && (
        <output className="pg-flag">
          {tx(
            phase === 'sampling'
              ? 'pgSampling'
              : phase === 'retarget'
                ? 'pgMapping'
                : 'pgWaitingMotion',
          )}
        </output>
      )}
      {interrupted && phase && <p className="pg-help">{tx('pgPaidDone')}</p>}
      <Problem
        reason={
          req.error ??
          job.error ??
          (interrupted && !b && !phase ? 'dispatch_unknown' : null)
        }
      />
      {!!contacts?.frames && contacts.prop_visible !== false && (
        <p
          className={
            contacts.hits.length ? 'text-xs text-warning-fg' : 'pg-help'
          }
        >
          {contacts.hits.length
            ? tx('pgSurfaceHits', {
                n: contacts.hits.length,
                f: contacts.hits[0],
              })
            : tx('pgSurfaceClear', { n: contacts.frames })}
        </p>
      )}
      {contacts?.anchors && (
        <div className="pg-synopsis">
          <strong>{tx('pgAnchorNative')}</strong>
          {(['L', 'R', 'grasp'] as const).map((k) => {
            const row = contacts.anchors?.[k]
            if (!row) return null
            return (
              <div className="pg-row" key={k}>
                <span>
                  {tx(
                    k === 'L' ? 'pgPlantL' : k === 'R' ? 'pgPlantR' : 'pgPalm',
                  )}
                </span>
                <div className="pg-push" />
                <code>
                  {tx('pgAnchorRow', {
                    n: row.samples,
                    mm: row.max_mm.toFixed(3),
                  })}
                </code>
              </div>
            )
          })}
        </div>
      )}
      {contacts?.soles && <SoleReport proof={contacts} />}
      {job.state === 'complete' &&
        (b ? <RenderOutput s={s} job={job} /> : <Candidate s={s} job={job} />)}
      {active && (job.state === 'queued' || !!b || !!phase) && (
        <Button
          size="sm"
          variant="outline"
          loading={req.isPending}
          onClick={() => (b ? open(true) : stop())}
        >
          {tx(b ? 'pgStopNow' : 'cancel')}
        </Button>
      )}
      {ask && active && (
        <ConfirmDialog
          open
          onOpenChange={open}
          title={tx('pgStop')}
          description={tx('pgStopHelp')}
          confirmLabel={tx('pgStopNow')}
          onConfirm={() => {
            stop()
            open(false)
          }}
        />
      )}
      {interrupted && (b || phase) && (
        <Button
          size="sm"
          disabled={job.revision_id !== data.revision.id}
          loading={req.isPending}
          onClick={() => req.mutate({ job, action: 'resume' })}
        >
          <RefreshCw />
          {tx(phase ? 'pgResumeLocal' : 'pgResume')}
        </Button>
      )}
      {job.model && (
        <div className="pg-help">
          {[
            job.model,
            job.tokens === null ? null : tx('usage', { n: job.tokens }),
            active
              ? null
              : job.cost_usd === null
                ? tx('costNotSet')
                : tx('costValue', { n: job.cost_usd.toFixed(6) }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </div>
      )}
      <Trace job={job} />
    </>
  )
}

export function Tasks({ s, submit }: { s: Stage; submit: Submit }) {
  const tx = useText()
  const recent = useJobs()
  const items =
    recent.data?.filter((j) => j.clip_id === s.id && (j.motion || j.bake)) ?? []
  const current = items.find((j) => j.id === s.deck)
  return (
    <>
      <Problem reason={recent.error} />
      {current ? (
        <>
          <div className="pg-row">
            <Button size="sm" variant="ghost" onClick={() => s.choose(null)}>
              <ArrowLeft />
              {tx('pgNewWork')}
            </Button>
            <span className="pg-push" />
            <Tool
              label={tx('checkActivity')}
              onClick={() => void recent.refetch()}
              disabled={recent.isFetching}
            >
              <RefreshCw />
            </Tool>
          </div>
          <Report s={s} key={current.id} job={current} />
        </>
      ) : (
        <RenderForm s={s} submit={submit} />
      )}
      {!!items.length && (
        <>
          <div className="pg-row">
            <strong>{tx('pgHistory')}</strong>
            <div className="pg-push" />
            <code>{items.length}</code>
          </div>
          <div className="pg-log">
            {items.map((j) => {
              const Icon = j.bake ? Clapperboard : Sparkles
              return (
                <button
                  className="pg-row"
                  type="button"
                  key={j.id}
                  onClick={() => s.choose(j.id)}
                  aria-current={j.id === s.deck}
                >
                  <Icon />
                  <span className="pg-ellip">
                    {tx(j.bake ? 'pgOutput' : 'pgProposal')} ·{' '}
                    {dateTime(j.created_at)}
                  </span>
                  <div className="pg-push" />
                  <span>{tx(j.state)}</span>
                  <ChevronRight />
                </button>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}
