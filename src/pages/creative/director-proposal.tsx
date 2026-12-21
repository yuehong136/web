import { useLayoutEffect, useRef } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  ChevronRight,
  CircleCheck,
  CircleDashed,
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
  projection,
  replaceDecision,
  type Row,
} from './director-model'
import { Miniature, useRowName } from './director-strip'
import { letter, money } from './direction'
import { stampedLabel } from './skill-model'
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
  const update = (v: Decision | null) => {
    d.patch((s) => ({
      edits: { ...s.edits, [row.id]: v },
      captions: { ...s.captions, [row.id]: 0 },
      compare: 'after',
    }))
  }
  function reset() {
    d.patch((s) => {
      const edits = { ...s.edits }
      delete edits[row.id]
      return { edits, captions: { ...s.captions, [row.id]: 0 } }
    })
  }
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
              className="aria-pressed:border-accent-line aria-pressed:bg-accent-soft aria-pressed:text-accent-fg"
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
              className="aria-pressed:border-accent-line aria-pressed:bg-accent-soft aria-pressed:text-accent-fg"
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
                className="aria-pressed:border-accent-line aria-pressed:bg-accent-soft aria-pressed:text-accent-fg"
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

function Beat({ d, m, row, beat, step }: EditorProps) {
  const tx = useText()
  const name = useRowName()(row)
  const selected = d.focused?.id === row.id
  const option = m.options.find((o) => o.id === step?.source)
  const available = m.options.find(
    (o) => o.targets.includes(row.id) && o.recipe,
  )
  const canPick = beat.source || available?.id
  const el = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const host = el.current?.closest('.da-scroll')
    if (!selected || !host || !el.current) return
    const box = el.current.getBoundingClientRect()
    const bounds = host.getBoundingClientRect()
    if (box.top < bounds.top || box.top > bounds.bottom - 85)
      el.current.scrollIntoView({ block: 'nearest' })
  }, [selected])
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
              {option
                ? (option.title ?? tx(stampedLabel(option)))
                : tx('daKeep')}
            </strong>
            <small>{row.name}</small>
          </span>
        </button>
        <Tool
          active={!!step}
          label={tx(step ? 'daSkip' : 'daInclude') + ' · ' + name}
          disabled={d.write.isPending || d.stale || (!step && !canPick)}
          onClick={() => {
            const v = step ? null : replaceDecision(beat, canPick!, row, m)
            d.patch((s) => ({
              focus: row.id,
              edits: { ...s.edits, [row.id]: v },
            }))
          }}
        >
          {step ? <CircleCheck /> : <CircleDashed />}
        </Tool>
      </div>
      {beat.reason && <p>{beat.reason}</p>}
      {selected && <Adjust {...{ d, m, row, beat, step }} />}
    </article>
  )
}

export function DirectorProposal({ d, m }: { d: Director; m: Mission }) {
  const tx = useText()
  const proposal = m.proposal!
  const problem = decisionProblem(m, d.steps, d.rows)
  const busy = d.write.isPending
  const paid = d.steps.filter(
    (s) => s.source === 'relight' || s.source === 'animate',
  ).length
  return (
    <>
      <div className="da-scroll">
        <div className="da-stack">
          <section className="da-section">
            <h2>{proposal.title || tx('daTreatment')}</h2>
            <p>{proposal.overview || tx('daSingle')}</p>
            <PlanningUsage mission={m} />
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
      {!d.stale && (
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
              disabled={busy || !!problem}
              onClick={d.preview}
            >
              {tx('daEstimate', { countItems: d.steps.length })}
              <ArrowRight />
            </Button>
          </div>
        </footer>
      )}
    </>
  )
}
