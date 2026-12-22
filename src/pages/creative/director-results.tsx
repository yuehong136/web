import { ExecutionTrail } from './director-activity'
import { MissionMethods } from './director-methods'
import { useEffect, useState } from 'react'
import { useDirectorSelection } from './use-director-selection'
import {
  ArrowRight,
  ArrowUpLeft,
  Check,
  Circle,
  CircleCheck,
  Clapperboard,
  CloudDownload,
  History,
  ListChecks,
  LoaderCircle,
  Pause,
  Play,
  Square,
  TriangleAlert,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { type Mission, working } from '@/api/creative-missions'
import { CompareRepair } from './repair-comparison'
import { InspectBatch } from './review-desk'
import { TakeInspection } from './take-inspection'
import { useText, Problem, Tool } from './common'
import { useSession } from './session'
import { Poster } from './media'
import { letter } from './direction'
import { type Director } from './use-director'
import {
  completedVariants,
  preferredVariant,
  stateLabel,
  type Row,
} from './director-model'
import { Miniature, useRowName } from './director-strip'
import { PlanningUsage } from './director-proposal'
import { stampedLabel } from './skill-model'
import { Usage } from './take-usage'

function Result({
  d,
  row,
  s,
}: {
  d: Director
  row: Row
  s: Mission['steps'][number]
}) {
  const session = useSession()
  const name = useRowName()(row)
  const tx = useText()
  const sid = s.shoot_id
  const shot = d.detail?.shoots.find((x) => x.id === sid)
  const options = completedVariants(d.detail, sid)
  const picked = d.state.choices[sid]
  const selected = d.focused?.id === row.id
  const variant = preferredVariant(options, picked?.variant) ?? 0
  const skill = shot?.scope.skill
  const current = shot?.items[variant]
  const asset = session.library.get(current?.asset_id ?? '')
  const el = useDirectorSelection(
    selected,
    d.state.selectionRequest,
    d.state.large,
  )
  const error = shot?.items.find((i) => i.error)?.error
  function select(i: number, include: boolean) {
    if (!options.includes(i)) return
    d.patch((v) => ({
      focus: row.id,
      grid: false,
      choices: { ...v.choices, [sid]: { include, variant: i } },
      compare: 'after',
    }))
  }
  return (
    <article
      ref={el}
      className="da-beat"
      data-selected={selected}
      data-included={picked?.include}
    >
      <div className="da-line">
        <button
          type="button"
          aria-pressed={selected}
          className="da-row-button"
          onClick={() => d.patch({ focus: row.id, grid: false })}
        >
          {asset ? (
            <span className="da-mini">
              <Poster asset={asset} space={session} />
            </span>
          ) : (
            <Miniature row={row} />
          )}
          <span>
            <strong>
              {name}
              {skill && ' · ' + (skill.title || tx(stampedLabel(skill)))}
            </strong>
            <small>
              {s.reused
                ? tx('daKeptLabel')
                : s.restart_local && s.state === 'pending'
                  ? tx('daLocalAwait')
                  : tx(stateLabel(s.state))}
              {options.length > 1 && ' · ' + letter(variant)}
            </small>
          </span>
        </button>
        {options.length > 0 && !d.stale && (
          <Tool
            active={!!picked?.include}
            label={tx(picked?.include ? 'daUnpick' : 'daPick') + ' · ' + name}
            disabled={d.write.isPending}
            onClick={() => select(variant, !picked?.include)}
          >
            {picked?.include ? <CircleCheck /> : <Circle />}
          </Tool>
        )}
      </div>
      {shot && <TakeInspection r={shot} index={variant} name={name} />}
      {!!shot && options.length > 1 && (
        <fieldset className="da-captions" aria-label={tx('daVersions')}>
          {options.map((i) => (
            <Button
              key={i}
              size="sm"
              variant="ghost"
              className="da-choice"
              aria-pressed={variant === i}
              disabled={d.write.isPending}
              onClick={() => select(i, picked?.include ?? false)}
            >
              <b>{letter(i)}</b>
              <span>{shot.scope.direction.variants[i].caption}</span>
            </Button>
          ))}
        </fieldset>
      )}
      {selected && options.length > 0 && !d.stale && (
        <Button
          size="sm"
          variant={picked?.include ? 'secondary' : 'outline'}
          onClick={() => select(variant, !picked?.include)}
          className="w-full"
          disabled={d.write.isPending}
        >
          {picked?.include ? <CircleCheck /> : <Check />}
          {tx(
            picked?.include
              ? 'daUnpick'
              : options.length > 1
                ? 'daChooseResult'
                : 'daPick',
            { letter: letter(variant) },
          )}
        </Button>
      )}
      {shot && s.cost.calls > 0 && <Usage r={shot} expanded={selected} />}
      {!!error && <Problem reason={error} />}
      {s.state === 'recoverable' && (
        <Button
          variant="outline"
          disabled={d.write.isPending}
          size="sm"
          onClick={() => d.collect(sid)}
        >
          <CloudDownload />
          {tx('daCollect')}
        </Button>
      )}
    </article>
  )
}
function Interrupt({ d, m }: { d: Director; m: Mission }) {
  const tx = useText()
  const busy = d.write.isPending
  return (
    <>
      <small>{tx(m.kind === 'plan' ? 'daStopPlan' : 'daStopNote')}</small>
      <div className="da-buttons">
        {m.kind === 'batch' && (
          <Button
            variant="outline"
            disabled={busy || !['queued', 'running'].includes(m.state)}
            onClick={() => d.control('pause')}
          >
            <Pause />
            {tx('daPause')}
          </Button>
        )}
        <Button
          variant="outline"
          disabled={busy || m.state === 'stopping'}
          onClick={() => d.control('stop')}
        >
          <Square />
          {tx('daStop')}
        </Button>
      </div>
    </>
  )
}
export function DirectorResults({ d, m }: { d: Director; m: Mission }) {
  const tx = useText()
  const live = working(m)
  const busy = d.write.isPending
  const completed = m.steps.filter((s) => s.state === 'complete')
  const valid = m.steps.filter(
    (s) => completedVariants(d.detail, s.shoot_id).length > 0,
  )
  const ready = valid.length > 0
  const unknown =
    m.state === 'uncertain' || m.steps.some((s) => s.state === 'uncertain')
  const all = d.picks.length === valid.length
  const retryable = m.steps.some((s) =>
    ['failed', 'skipped', 'stopped', 'pending'].includes(s.state),
  )
  const timing = m.remaining?.expires
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    if (!timing) return
    const id = window.setTimeout(
      () => tick(Date.now()),
      Math.max(0, timing * 1000 - Date.now()) + 20,
    )
    return () => clearTimeout(id)
  }, [timing])
  const canResume =
    m.state === 'paused' &&
    !!timing &&
    now < timing * 1000 &&
    m.steps.every(
      (s) =>
        s.state !== 'pending' ||
        !s.cost.calls ||
        m.remaining?.routes?.some((r) => r.shoot_id === s.shoot_id),
    ) &&
    !m.steps.some((s) => s.state !== 'pending' && s.state !== 'complete')
  const restarting =
    canResume &&
    !d.stale &&
    m.steps.some((s) => s.state === 'pending' && s.restart_local)
  function pickAll() {
    const choices = Object.fromEntries(
      valid.map((s) => [
        s.shoot_id,
        {
          include: !all,
          variant:
            preferredVariant(
              completedVariants(d.detail, s.shoot_id),
              d.state.choices[s.shoot_id]?.variant,
            ) ?? 0,
        },
      ]),
    )
    d.patch({ choices })
  }
  if (m.kind === 'plan')
    return (
      <>
        <div className="da-scroll">
          <div className="da-first" aria-live="polite">
            {live ? (
              <LoaderCircle className="motion-safe:animate-spin" />
            ) : (
              <TriangleAlert />
            )}
            <h2>
              {tx(
                live && m.scope.inspect_id
                  ? 'vqWait'
                  : live && m.state === 'running' && m.scope.arc?.auto_trial
                    ? 'sqAutoRun'
                    : live && m.state === 'sending'
                      ? 'daPlannerWaiting'
                      : stateLabel(m.state),
              )}
            </h2>
            {live ? <p>{tx('daNavigate')}</p> : <PlanningUsage mission={m} />}
            {unknown ? (
              <p className="da-warning">{tx('daSuspended')}</p>
            ) : (
              <Problem reason={m.error} />
            )}
          </div>
          <ExecutionTrail m={m} d={d} />
        </div>
        <footer className="da-footer">
          {live ? (
            <Interrupt d={d} m={m} />
          ) : m.scope.inspect_id ? (
            <Button
              variant="outline"
              onClick={() => d.show(m.scope.inspect_id!)}
            >
              <ArrowUpLeft />
              {tx('vqPast')}
            </Button>
          ) : !d.stale ? (
            <Button variant="outline" onClick={() => d.follow(false)}>
              <ArrowUpLeft />
              {tx('daRetryPlan')}
            </Button>
          ) : (
            <Button variant="outline" onClick={d.compose}>
              {tx('daNew')}
            </Button>
          )}
        </footer>
      </>
    )
  return (
    <>
      <div className="da-scroll">
        <div className="da-stack">
          <MissionMethods m={m} shoots={d.detail?.shoots} />
          <section className="da-section">
            <h2>{m.title || tx('daTreatment')}</h2>
            <div className="da-kv" aria-live="polite">
              <span className="da-kicker">
                {live ? (
                  <LoaderCircle className="motion-safe:animate-spin" />
                ) : (
                  <Clapperboard />
                )}
                {tx(stateLabel(m.state))}
              </span>
              <small>
                {tx('daDone', {
                  done: completed.length,
                  total: m.steps.length,
                })}
              </small>
            </div>
            <div className="da-progress" aria-hidden="true">
              {m.steps.map((s) => (
                <i key={s.shoot_id} data-state={s.state} />
              ))}
            </div>
            {unknown ? (
              <p className="da-info da-warning">
                <TriangleAlert />
                {tx('daSuspended')}
              </p>
            ) : restarting ? (
              <p className="da-info">{tx('daLocalReady')}</p>
            ) : (
              <Problem reason={m.error} />
            )}
            <ExecutionTrail m={m} d={d} />
            {live && <small>{tx('daNavigate')}</small>}
            {!live && !restarting && !ready && (
              <small>{tx('daNoResults')}</small>
            )}
            {ready &&
              m.scope.inspect_id &&
              !live &&
              d.detail &&
              completed.length === m.steps.length && (
                <CompareRepair d={d} detail={d.detail} key={m.id} />
              )}
            {ready && <InspectBatch d={d} />}
            {ready && !d.stale && <small>{tx('daReviewNote')}</small>}
            <div className="da-kv">
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => d.show(m.parent_id!)}
              >
                <History />
                {tx('daViewPlan')}
              </Button>
              {ready && !d.stale && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={pickAll}
                >
                  <ListChecks />
                  {tx(all ? 'daNone' : 'daPickAll')}
                </Button>
              )}
            </div>
          </section>
          <section className="da-section">
            {m.steps.map((s) => {
              const row = d.rows.find((r) => r.id === s.target_id)
              return row && <Result key={s.shoot_id} {...{ s, row, d }} />
            })}
          </section>
          {retryable && !live && !unknown && !d.stale && !canResume && (
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={d.redo}
            >
              {tx('daRetryRemaining')}
            </Button>
          )}
        </div>
      </div>
      {(live || m.state === 'paused' || (ready && !d.stale)) && (
        <footer className="da-footer">
          {live ? (
            <Interrupt d={d} m={m} />
          ) : (
            <>
              {m.state === 'paused' && (
                <div className="da-buttons">
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => d.control('stop')}
                  >
                    <Square />
                    {tx('daStop')}
                  </Button>
                  {canResume && !d.stale && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => d.control('resume')}
                    >
                      <Play />
                      {tx('daResume')}
                    </Button>
                  )}
                </div>
              )}
              {ready && !d.stale && (
                <Button
                  disabled={busy || !d.picks.length}
                  loading={busy}
                  onClick={d.audition}
                >
                  {tx('daApply', { countItems: d.picks.length })}
                  <ArrowRight />
                </Button>
              )}
            </>
          )}
        </footer>
      )}
    </>
  )
}
