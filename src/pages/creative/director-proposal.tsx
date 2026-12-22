import { ExecutionTrail } from './director-activity'
import { MissionMethods } from './director-methods'
import { useDirectorSelection } from './use-director-selection'
import {
  ArrowRight,
  ArrowRightLeft,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  GitCompareArrows,
  Crosshair,
  Info,
  MessagesSquare,
  RotateCcw,
  Undo2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Slider } from '@/components/ui/slider'
import type { Decision, Mission, Suggestion } from '@/api/creative-missions'
import { useText, Tool } from './common'
import {
  decisionProblem,
  differs,
  restoreLocal,
  projection,
  replaceDecision,
  type Row,
} from './director-model'
import { Miniature, useRowName } from './director-strip'
import { letter, money } from './direction'
import { stampedLabel } from './skill-model'
import { pairedFinding } from './review-samples'
import {
  ReviewSummary,
  ReviewNotes,
  ReviewActions,
  findingLabel,
} from './review-findings'
import { SequenceProposal } from './sequence-proposal'
import type { Director } from './use-director'
export function PlanningUsage({ mission: m }: { mission: Mission }) {
  const tx = useText()
  if (!m.model) return <small>{tx('daLocalOnly')}</small>
  const usd = m.usage?.cost_usd
  const amount = usd != null ? money('USD', Math.round(usd * 1e6)) : null
  return (
    <small
      className="da-usage"
      title={m.usage?.price_source ?? m.model.provider}
    >
      {m.model.name}
      {m.usage?.tokens != null && (
        <> · {tx('takeUsed', { n: m.usage.tokens })}</>
      )}{' '}
      · {amount ? tx('daSpent') + ' ' + amount : tx('daCostUnknown')}
    </small>
  )
}
type EditorProps = {
  d: Director
  m: Mission
  row: Row
  beat: Suggestion
  step?: Decision
}
function Adjust({ d, m, row, beat, step }: EditorProps) {
  const tx = useText()
  const options = m.options.filter(
    (o) => o.targets.includes(row.id) && (!!o.recipe || o.id === beat.source),
  )
  const option = options.find((o) => o.id === step?.source)
  const { titles, problem } = projection(m, step, row)
  const pick = d.state.captions[row.id] ?? 0
  const update = (v: Decision | null) => d.decide(row.id, v)
  const reset = () => d.decide(row.id, undefined)
  const edited = Object.hasOwn(d.state.edits, row.id)
  return (
    <fieldset className="da-adjust" disabled={d.stale || d.write.isPending}>
      <div className="da-line">
        <Select
          value={step?.source ?? 'keep'}
          onValueChange={(source) =>
            update(replaceDecision(beat, source, row, m))
          }
          disabled={d.stale || d.write.isPending}
        >
          <SelectTrigger aria-label={tx('daDirection')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.title ?? tx(stampedLabel(o))}
                {o.id === beat.source && ' · ' + tx('daSuggestions')}
              </SelectItem>
            ))}
            <SelectItem value="keep">{tx('daKeep')}</SelectItem>
          </SelectContent>
        </Select>
        {edited && (
          <Tool label={tx('daReset')} onClick={reset}>
            <RotateCcw />
          </Tool>
        )}
      </div>
      {step && option?.tool === 'camera/1' && (
        <>
          <div className="da-kv">
            <span>{tx('daZoom')}</span>
            <code>{step.controls.strength}%</code>
          </div>
          <Slider
            disabled={d.stale || d.write.isPending}
            value={[step.controls.strength]}
            min={0}
            max={150}
            aria-label={tx('daZoom')}
            onValueChange={([strength]) =>
              update({ ...step, controls: { ...step.controls, strength } })
            }
          />
          <div className="da-line">
            <Button
              size="sm"
              variant="outline"
              className="da-choice"
              aria-pressed={step.controls.mirror}
              onClick={() =>
                update({
                  ...step,
                  controls: { ...step.controls, mirror: !step.controls.mirror },
                })
              }
            >
              <ArrowRightLeft />
              {tx('daMirror')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="da-choice"
              aria-pressed={step.controls.reverse}
              onClick={() =>
                update({
                  ...step,
                  controls: {
                    ...step.controls,
                    reverse: !step.controls.reverse,
                  },
                })
              }
            >
              <Undo2 />
              {tx('daReverse')}
            </Button>
          </div>
        </>
      )}
      {step && option?.tool === 'title/1' && (
        <>
          <Textarea
            aria-label={tx('daCaption')}
            value={step.value}
            maxLength={280}
            rows={2}
            onChange={(e) => update({ ...step, value: e.target.value })}
          />
          <div className="da-captions">
            {titles.map((t, i) => (
              <Button
                variant="ghost"
                key={i}
                className="da-choice"
                aria-pressed={pick === i}
                onClick={() =>
                  d.patch((s) => ({
                    captions: { ...s.captions, [row.id]: i },
                    compare: 'after',
                  }))
                }
              >
                <b>{letter(i)}</b>
                <span>{t}</span>
              </Button>
            ))}
          </div>
        </>
      )}
      {step && !option?.recipe && (
        <>
          <small>{tx('daOriginalPlan')}</small>
          <p className="da-copy">{step.value}</p>
          {step.source === 'relight' && row.asset?.kind === 'video' && (
            <small className="da-warning">{tx('daFrameOnly')}</small>
          )}
        </>
      )}
      {problem && (
        <small role="alert" className="da-warning">
          {tx(problem)}
        </small>
      )}
    </fieldset>
  )
}

function Changes({
  d,
  proposal,
}: {
  d: Director
  proposal: NonNullable<Mission['proposal']>
}) {
  const tx = useText()
  const baseline = d.detail?.baseline
  if (!baseline) return null
  const changed = proposal.beats.filter((beat) => {
    const old = baseline.find((b) => b.target_id === beat.target_id)
    return (
      !old ||
      differs(
        old,
        d.steps.find((s) => s.target_id === beat.target_id),
      )
    )
  })
  const at = changed.findIndex((b) => b.target_id === d.focused?.id)
  return (
    <div className="da-changes">
      <GitCompareArrows aria-hidden="true" />
      <span>
        <strong>{tx('daVsPrior')}</strong>
        <small aria-live="polite">
          {changed.length
            ? tx('daChanges', {
                changed: changed.length,
                same: proposal.beats.length - changed.length,
              })
            : tx('daNoDiff')}
        </small>
      </span>
      {!!changed.length && (
        <Tool
          label={tx('daNextDelta')}
          onClick={() => d.locate(changed[(at + 1) % changed.length].target_id)}
        >
          <Crosshair />
        </Tool>
      )}
    </div>
  )
}
function Previous({
  d,
  m,
  row,
  step,
  prior,
  selected,
}: Omit<EditorProps, 'beat'> & { prior: Suggestion; selected: boolean }) {
  const tx = useText()
  const prev = m.options.find((o) => o.id === prior.source)
  const value = restoreLocal(prior, row, m)
  const text = !prior.source
    ? tx('daKeep')
    : prev
      ? (prev.title ?? tx(stampedLabel(prev)))
      : tx('daLastUnavailable')
  const settings = prior.controls
  const details =
    prev?.tool === 'camera/1'
      ? [
          settings.strength + '%',
          settings.reverse && tx('daReverse'),
          settings.mirror && tx('daMirror'),
        ]
          .filter(Boolean)
          .join(' · ')
      : prior.value
  const delta = !prior.source
    ? 'daDiffAdd'
    : !step
      ? 'daDiffRemove'
      : prior.source !== step.source
        ? 'daDiffReplace'
        : prior.value !== step.value
          ? 'daDiffText'
          : 'daDiffSetting'
  return (
    <div className="da-prior-step">
      <span>{tx(delta)}</span>
      {selected && (
        <>
          <p>
            {tx('daWas')} · {text}
            {details && ' · ' + details}
          </p>
          {value !== undefined && !d.stale && (
            <Button
              size="sm"
              variant="outline"
              disabled={d.write.isPending}
              onClick={() => d.decide(row.id, value)}
            >
              <Undo2 />
              {tx('daReinstate')}
            </Button>
          )}
          {value === undefined &&
            (prior.source === 'animate' || prior.source === 'relight') && (
              <small>{tx('daPaidAgain')}</small>
            )}
        </>
      )}
    </div>
  )
}
function Beat({ d, m, row, beat, step }: EditorProps) {
  const tx = useText()
  const name = useRowName()(row)
  const selected = d.focused?.id === row.id
  const option = m.options.find((o) => o.id === step?.source)
  const available = m.options.find(
    (o) => o.targets.includes(row.id) && o.recipe,
  )
  const findings = m.proposal?.findings ?? []
  const entry = findings.find((x) => x.target_id === row.id)
  const finding = entry ? pairedFinding(entry, findings) : undefined
  const canPick = beat.source || (!finding ? available?.id : undefined)
  const editable = !finding || (!!beat.source && !m.trial_id)
  const prior = d.detail?.baseline?.find((b) => b.target_id === row.id)
  const el = useDirectorSelection(
    selected,
    d.state.selectionRequest,
    d.state.large,
  )
  return (
    <article
      ref={el}
      className="da-beat"
      data-selected={selected}
      data-included={!!step}
    >
      <div className="da-line">
        <button
          type="button"
          className="da-row-button"
          aria-pressed={selected}
          onClick={() => d.patch({ focus: row.id, grid: false })}
        >
          <Miniature row={row} />
          <span>
            <strong>
              {name} ·{' '}
              {finding && !option
                ? tx(findingLabel(finding))
                : option
                  ? (option.title ?? tx(stampedLabel(option)))
                  : tx('daKeep')}
            </strong>
            <small>{row.name}</small>
          </span>
        </button>
        {editable && (
          <Tool
            active={!!step}
            label={tx(step ? 'daSkip' : 'daInclude') + ' · ' + name}
            disabled={d.write.isPending || d.stale || (!step && !canPick)}
            onClick={() => {
              const v = step
                ? null
                : (d.state.parked[row.id] ??
                  replaceDecision(beat, canPick!, row, m))
              d.decide(row.id, v)
            }}
          >
            {step ? <CircleCheck /> : <CircleDashed />}
          </Tool>
        )}
      </div>
      {prior && differs(prior, step) && (
        <Previous {...{ d, m, row, step, prior, selected }} />
      )}
      {finding ? (
        <ReviewNotes f={finding} d={d} repair={!!beat.source && !m.trial_id} />
      ) : (
        beat.reason && <p>{beat.reason}</p>
      )}
      {selected && editable && <Adjust {...{ d, m, row, beat, step }} />}
    </article>
  )
}

export function DirectorProposal({ d, m }: { d: Director; m: Mission }) {
  const tx = useText()
  const proposal = m.proposal!
  const problem = decisionProblem(m, d.steps, d.rows)
  const tried = !!m.trial_id && !Object.keys(d.state.edits).length
  const busy = d.write.isPending
  const paid = d.steps.filter(
    (s) => s.source === 'relight' || s.source === 'animate',
  ).length
  return (
    <>
      <div className="da-scroll">
        <div className="da-stack">
          <MissionMethods m={m} />
          <section className="da-section">
            {proposal.findings?.length ? (
              <ReviewSummary proposal={proposal} />
            ) : (
              <>
                <h2>{proposal.title || tx('daTreatment')}</h2>
                <p>{proposal.overview || tx('daSingle')}</p>
              </>
            )}
            <PlanningUsage mission={m} />
            <ExecutionTrail m={m} d={d} />
            {m.scope.arc && <SequenceProposal d={d} m={m} />}
            <Changes d={d} proposal={proposal} />
            {proposal.attention.length > 0 && (
              <details className="da-disclosure">
                <summary>
                  {tx('daAttention')} · {proposal.attention.length}
                </summary>
                {proposal.attention.map((v, i) => (
                  <p key={i}>{v}</p>
                ))}
              </details>
            )}
          </section>
          {d.focused && m.scope.references.includes(d.focused.id) && (
            <div className="da-info">
              <Info />
              {tx('daProtected')}
            </div>
          )}
          <div className="da-section">
            {proposal.beats.map((beat) => {
              const row = d.rows.find((r) => r.id === beat.target_id)
              const step = d.steps.find((s) => s.target_id === beat.target_id)
              return (
                row && <Beat d={d} key={row.id} {...{ beat, step, row, m }} />
              )
            })}
          </div>
        </div>
      </div>
      {m.scope.inspect_id ? (
        <ReviewActions d={d} m={m} problem={problem} />
      ) : (
        !d.stale && (
          <footer className="da-footer">
            <small>
              {busy
                ? tx('daPreflighting')
                : problem
                  ? tx(problem)
                  : paid
                    ? tx('daCalls', { calls: paid })
                    : tx('daNoCall')}
            </small>
            <div className="da-buttons">
              <Button
                variant="outline"
                onClick={() => d.follow(!!m.model)}
                disabled={busy}
              >
                {m.model ? <MessagesSquare /> : <ChevronRight />}
                {tx(m.model ? 'daFollow' : 'daBack')}
              </Button>
              <Button
                loading={busy}
                disabled={busy || (!tried && !!problem)}
                onClick={tried ? () => d.show(m.trial_id!) : d.preview}
              >
                {tried
                  ? tx('sqTry')
                  : tx('daEstimate', { countItems: d.steps.length })}
                <ArrowRight />
              </Button>
            </div>
          </footer>
        )
      )}
    </>
  )
}
