import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  CircleAlert,
  CircleDashed,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Square,
  Target as Crosshair,
} from 'lucide-react'
import { creative } from '@/api/creative'
import { firstPending, isActive, type SceneRun } from '@/api/creative-runs'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { dateTime, Problem, Tool, useText } from './common'
import { useDesk, useSession } from './session'
import { isDirty } from './desk'
import { StepResult } from './scene-result'
import { sceneTree, type Tree } from './scene-tree'
import {
  modeTitles,
  progress,
  statuses,
  targetList,
  titleOf,
  waiting,
} from './scene-work'
import { indexCut } from './timeline'
import { TICK } from './dialogue-clock'
import { ScenePoster } from './scene-index'
import { secs } from './cue-strip'
import { money } from './direction'

type Control = {
  pending: boolean
  busy: boolean
  history: () => void
  create: () => void
  refresh: () => void
  control: (action: 'pause' | 'stop' | 'resume') => void
}
function Counts({ run }: { run: SceneRun }) {
  const tx = useText()
  const n = run.steps.filter((s) => s.state === 'ready').length
  return (
    <span className="cs-run-count" data-active={isActive(run) || waiting(run)}>
      {tx(statuses[run.state])} · {n}/{run.steps.length}
    </span>
  )
}
export function SceneHistory({
  items,
  select,
  create,
  refresh,
}: { items: SceneRun[]; select: (id: string) => void } & Pick<
  Control,
  'create' | 'refresh'
>) {
  const tx = useText()
  return (
    <div className="cs-seq-form">
      <section>
        <div className="cs-line">
          <strong>{tx('runHistory')}</strong>
          <Tool label={tx('runRefresh')} onClick={refresh}>
            <RefreshCw />
          </Tool>
          <Tool label={tx('runMake')} onClick={create}>
            <Plus />
          </Tool>
        </div>
        {!items.length && <p>{tx('runNoHistory')}</p>}
        {items.map((run) => (
          <button
            type="button"
            key={run.id}
            className="cs-run-row"
            onClick={() => select(run.id)}
          >
            <span>
              <strong>{tx(modeTitles[run.selection.mode])}</strong>
              <small>
                {[dateTime(run.created_at), run.model, run.selection.voice]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            </span>
            <Counts run={run} />
            <ChevronRight />
          </button>
        ))}
      </section>
    </div>
  )
}
export function SceneReceipt({
  run,
  pending,
  busy,
  history,
  create,
  control,
  refresh,
}: Control & { run: SceneRun }) {
  const tx = useText(),
    { store, pid, owner, library } = useSession()
  const base = useDesk((s) => s.base),
    dirty = useDesk(isDirty)
  const current = base.id === run.revision_id
  const [stopping, stop] = useState(false)
  const past = useQuery({
    queryKey: ['creative', owner, pid, 'scene-version', run.revision_id],
    queryFn: ({ signal }) => creative.revision(pid, run.revision_id, signal),
    enabled: !current,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  })
  const revision = current ? base : past.data
  const tree = useMemo(
    () =>
      revision
        ? sceneTree(revision.document, indexCut(revision.document, library))
        : null,
    [revision, library],
  )
  const active = isActive(run),
    paused = waiting(run)
  const canPause = run.state === 'queued' || run.state === 'running'
  const left = run.steps.length - firstPending(run)
  return (
    <>
      <div className="cs-seq-form">
        <section>
          <div className="cs-line">
            <Tool label={tx('runHistory')} onClick={history}>
              <ArrowLeft />
            </Tool>
            <strong>{tx(modeTitles[run.selection.mode])}</strong>
            <Tool label={tx('runRefresh')} onClick={refresh}>
              <RefreshCw />
            </Tool>
            {!active && !paused && (
              <Button
                variant="ghost"
                size="sm"
                onClick={create}
                disabled={pending}
              >
                <Plus />
                {tx('runMake')}
              </Button>
            )}
          </div>
          <small>
            {[
              revision && tx('runBound', { n: revision.number }),
              dateTime(run.created_at),
              run.model,
              run.selection.voice,
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
          <div className="cs-line" aria-live="polite">
            <Counts run={run} />
            {!!left && <small>{tx('runAwait', { n: left })}</small>}
          </div>
          <div className="cs-run-meter" aria-hidden="true">
            {run.steps.map((step, i) => (
              <i
                key={step.target_id}
                data-state={step.state}
                data-allowed={active && i < run.until}
              />
            ))}
          </div>
          {!current ? (
            <p>{tx('runOld')}</p>
          ) : active ? (
            <p>{tx(run.model ? 'runHalt' : 'runBackground')}</p>
          ) : (
            paused && <p>{tx(dirty ? 'runRevision' : 'runHold')}</p>
          )}
          {run.error && !run.steps.some((s) => s.error === run.error) && (
            <Problem reason={run.error} />
          )}
          {!current && past.error && <Problem reason={past.error} />}
        </section>
        {tree && <ReceiptSteps run={run} current={current} tree={tree} />}
      </div>
      {(active || paused) && (
        <footer className="cs-run-foot">
          <div className="cs-run-stop">
            <Button
              variant="outline"
              size="sm"
              onClick={() => stop(true)}
              disabled={pending || run.state === 'stopping'}
            >
              <Square />
              {tx('runEnd')}
            </Button>
            {paused ? (
              <Button
                size="sm"
                disabled={!current || dirty || busy || pending}
                onClick={() => {
                  store.setState({ playing: false })
                  control('resume')
                }}
              >
                <Play />
                {tx('runContinue')}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                disabled={!canPause || pending}
                onClick={() => control('pause')}
              >
                <Pause />
                {tx('runPause')}
              </Button>
            )}
          </div>
        </footer>
      )}
      <ConfirmDialog
        open={stopping}
        onOpenChange={stop}
        onConfirm={() => {
          stop(false)
          control('stop')
        }}
        title={tx('runEndTitle')}
        description={tx('runEndHint')}
        confirmLabel={tx('runEnd')}
        cancelLabel={tx('cancel')}
        variant="destructive"
      />
    </>
  )
}
function ReceiptSteps({
  run,
  tree,
  current,
}: {
  run: SceneRun
  tree: Tree
  current: boolean
}) {
  const tx = useText(),
    { store } = useSession()
  const doc = useDesk((s) => s.doc)
  const byId = useMemo(
    () => new Map(targetList(tree, run.selection.mode).map((t) => [t.id, t])),
    [run.selection.mode, tree],
  )
  return run.steps.map((unit, i) => {
    const target = byId.get(unit.target_id)
    const step = unit.state,
      done = step === 'ready'
    const Icon = done
      ? Check
      : step === 'failed' || step === 'uncertain'
        ? CircleAlert
        : CircleDashed
    const detail = [
      target?.block.episode?.title,
      tx('lineDuration', { n: secs(unit.samples) }),
      unit.cached && tx('runCache'),
      run.selection.mode === 'voice' &&
        unit.estimate_micros != null &&
        tx('runEstimate', { amount: money('USD', unit.estimate_micros)! }),
    ].filter(Boolean)
    const jump = () => {
      const clip = doc.clips.find((c) => c.id === unit.clip_id)
      if (!clip) return
      const line = clip.script?.lines.find((c) => c.id === unit.target_id)
      const time = doc.clips
        .slice(0, doc.clips.indexOf(clip))
        .reduce((n, c) => n + c.frames, 0)
      store
        .getState()
        .move(time + Math.floor((line?.start ?? 0) / TICK), clip.id)
      store.setState({ sceneLine: line?.id ?? null })
    }
    return (
      <section key={unit.target_id} className="cs-run-step" data-step={step}>
        <div className="cs-run-target">
          {target && <ScenePoster item={target.shot} />}
          <div>
            <strong>
              {target ? titleOf(target) : tx('runOrder', { n: i + 1 })}
            </strong>
            <small>{detail.join(' · ')}</small>
          </div>
          {current && target && (
            <Tool
              label={tx('scopeJump', { n: target.shot.index + 1 })}
              onClick={jump}
            >
              <Crosshair />
            </Tool>
          )}
        </div>
        <small className="cs-step-status">
          <Icon className={step === 'active' ? 'animate-spin' : undefined} />
          {tx(
            step === 'pending' && i >= run.until && waiting(run)
              ? 'runWaiting'
              : progress[step],
          )}
        </small>
        <StepResult
          run={run}
          unit={unit}
          tree={tree}
          target={target}
          current={current}
        />
      </section>
    )
  })
}
