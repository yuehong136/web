import { MethodSet } from '@/components/skill-use/method-readable'
import { useState, useEffect, useId } from 'react'
import { ArrowLeft, Check, Clock3, Info, Send, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { type ApprovalOffer, type PlanOffer } from '@/api/creative-missions'
import { type Consent } from '@/api/creative-shoots'
import { getCurrentLanguage } from '@/locales/i18n'
import { money, numberTag } from './direction'
import { useText, type Label as Key } from './common'
import { permitted } from './director-model'
import { Miniature, useRowName } from './director-strip'
import { stampedLabel } from './skill-model'
import type { Director } from './use-director'

export function Cost({ budget: b }: { budget: ApprovalOffer['budget'] }) {
  const tx = useText()
  const usd = b.usd_micros ? money('USD', b.usd_micros) : null
  const cny = b.cny_micros ? money('CNY', b.cny_micros) : null
  const amount = [usd, cny].filter(Boolean).join(' + ')
  if (!b.calls) return <span>{tx('daLocalOnly')}</span>
  return (
    <span className="da-cost">
      <span>{tx('daCalls', { calls: b.calls })}</span>
      {amount && <b>{tx('daEstimated', { price: amount })}</b>}
      {b.unpriced > 0 && <b>{tx('daUnknown', { calls: b.unpriced })}</b>}
    </span>
  )
}
export function Grant({
  offer,
  value,
  onChange,
}: {
  offer: ApprovalOffer
  value: Consent
  onChange: (value: Consent) => void
}) {
  const uid = useId(),
    tx = useText()
  const flags: [keyof Consent, boolean, Key][] = [
    ['accept_metered', offer.budget.metered, 'daMeter'],
    ['accept_unknown', offer.budget.unknown, 'daUnpriced'],
    ['acknowledge_previous', offer.budget.previous, 'daRepeatUnknown'],
  ]
  return (
    <>
      {flags.map(
        ([key, visible, label]) =>
          visible && (
            <Label htmlFor={uid + key} className="da-check" key={key}>
              <Checkbox
                checked={value[key]}
                id={uid + key}
                onCheckedChange={(v) => onChange({ ...value, [key]: v })}
              />
              <span>{tx(label)}</span>
            </Label>
          ),
      )}
    </>
  )
}

function PlanRead({
  offer,
  goal,
  d,
}: {
  offer: PlanOffer
  goal: string
  d: Director
}) {
  const tx = useText()
  const { context: c, model, stills } = offer
  const inspecting = !!d.scope.inspect_id
  const name = useRowName()
  return (
    <>
      <div className="da-section">
        <h2>{tx(inspecting ? 'vqApproval' : 'daReviewPlan')}</h2>
        <div className="da-kicker">
          <ShieldCheck />
          {tx(
            d.write.isPending
              ? inspecting
                ? 'vqSubmitting'
                : 'daSubmitting'
              : 'daNoSend',
          )}
        </div>
        <p>
          {tx(
            inspecting
              ? d.scope.reframe
                ? 'rfCharge'
                : 'vqCharge'
              : d.scope.arc?.auto_trial
                ? 'sqAutoConfirm'
                : 'daPlanNote',
          )}
        </p>
        {d.scope.reframe && (
          <strong>{tx('rfCount', { n: d.scope.reframe.length })}</strong>
        )}
        {c.methods && d.scope.methods && (
          <MethodSet values={c.methods} uses={d.scope.methods.uses} />
        )}
        {d.scope.arc && c.sequence && (
          <strong>
            {tx('sqHandOff', {
              scenes: c.sequence.groups.length,
              pace: tx(
                d.scope.arc.pace === 'rise'
                  ? 'sqRise'
                  : d.scope.arc.pace === 'steady'
                    ? 'sqSteady'
                    : 'sqRelease',
              ),
            })}
          </strong>
        )}
      </div>
      <div className="da-box">
        <strong>
          {model?.name} · {model?.instance}
        </strong>
        <small>{model?.provider}</small>
        <p className="da-copy">{goal}</p>
      </div>
      <section className="da-section">
        <h3>{tx(inspecting ? 'vqScopeRead' : 'daScopeRead')}</h3>
        <small>
          {inspecting
            ? tx('vqDisclosure', {
                shots: c.slots.length,
                frames: stills.length,
              })
            : tx('daDisclose', {
                frames: stills.length,
                slots: c.slots.length,
              })}
        </small>
        {c.slots.map((slot, i) => {
          const row = d.selected[i]
          const group = c.sequence?.groups.find((g) =>
            g.slots.includes(slot.slot),
          )
          const notes = [
            group && group.slots[0] === slot.slot && group.gap > 0
              ? tx('sqGap', { n: group.gap })
              : '',
            slot.group,
            slot.episode,
            slot.scene,
            slot.scene_note,
            slot.note,
            slot.previous?.reason,
            slot.previous?.value,
          ].filter(Boolean)
          if (!row) return null
          return (
            <div key={slot.slot} className="da-input-item">
              <button
                type="button"
                className="da-row-button"
                onClick={() => d.locate(row.id)}
                aria-current={row.id === d.focused?.id}
              >
                {inspecting ? (
                  <b className="vq-digits">
                    {numberTag(slot.image!)}–
                    {numberTag(slot.evidence!.at(-1)!.image)}
                  </b>
                ) : slot.image ? (
                  <img
                    alt={tx('daFrameRead')}
                    src={'data:image/jpeg;base64,' + stills[slot.image - 1]}
                  />
                ) : (
                  <b>{numberTag(slot.slot)}</b>
                )}
                <span>
                  <strong>{slot.name || name(row)}</strong>
                  <small>
                    {name(row)} ·{' '}
                    {tx(
                      inspecting
                        ? d.scope.reframe?.includes(row.id)
                          ? 'rfPermit'
                          : 'vqStarting'
                        : slot.editable
                          ? 'daEdit'
                          : 'daRef',
                    )}
                  </small>
                </span>
              </button>
              {notes.map((line, j) => (
                <p className="da-copy" key={j}>
                  {line}
                </p>
              ))}
              {slot.lines?.map((l, j) => (
                <p className="da-copy" key={j}>
                  {l.speaker} {l.text}
                </p>
              ))}
              {slot.continuity?.map((l, j) => (
                <p className="da-copy" key={j}>
                  {[l.name, l.note, l.exception].filter(Boolean).join(' · ')}
                </p>
              ))}
            </div>
          )
        })}
        <small>{tx(inspecting ? 'vqSourceCall' : 'daPlanSending')}</small>
      </section>
      <details className="da-disclosure">
        <summary>
          {tx('daToolsRead')} · {c.options.length}
        </summary>
        {c.options.map((o) => (
          <div className="da-kv" key={o.option}>
            <span>{numberTag(o.option)}</span>
            <span>
              {o.option <=
              4 + Number(!!d.scope.image_id) + Number(!!d.scope.video_id)
                ? tx(stampedLabel({ id: o.name, tool: o.tool }))
                : o.name}
            </span>
          </div>
        ))}
      </details>
      <details className="da-disclosure">
        <summary>{tx('daShowRaw')}</summary>
        <pre dir="auto">{JSON.stringify({ goal, ...c }, null, 2)}</pre>
      </details>
    </>
  )
}

function BatchRead({ d }: { d: Director }) {
  const r = d.state.review
  const tx = useText()
  const name = useRowName()
  if (!r || r.kind === 'plan') return null
  if (r.kind === 'resume')
    return (
      <>
        <h2>{tx('daResume')}</h2>
        <p>{tx('daResumeNote')}</p>
        {r.mission.steps
          .filter((s) => s.state === 'pending')
          .map((s) => {
            const row = d.rows.find((x) => x.id === s.target_id)
            const route = r.offer.routes?.find((v) => v.shoot_id === s.shoot_id)
            const step = r.mission.draft?.steps.find(
              (x) => x.target_id === s.target_id,
            )
            return (
              row && (
                <article className="da-box" key={row.id}>
                  <strong>
                    {name(row)} · {row.name}
                  </strong>
                  {s.restart_local && <small>{tx('daLocalItem')}</small>}
                  {route && (
                    <>
                      <strong>
                        {route.name} · {route.instance}
                      </strong>
                      <small>
                        {route.provider} ·{' '}
                        {tx(row.layer ? 'daLayerOriginal' : 'daFirstFrame')}
                        {step?.source === 'animate' &&
                          ' · ' + tx('seconds', { n: route.seconds })}
                      </small>
                    </>
                  )}
                  {!!step?.value && <p className="da-copy">{step.value}</p>}
                  <small>
                    {s.cost.calls
                      ? (money(s.cost.currency, s.cost.amount_micros) ??
                        tx('daCostUnknown'))
                      : tx('daNoInput')}
                  </small>
                </article>
              )
            )
          })}
      </>
    )
  const kept = r.offer.entries.filter((e) => e.reused).length
  const fresh = r.offer.entries.length - kept
  return (
    <>
      <section className="da-section">
        <h2>{tx('daReviewBatch')}</h2>
        <p>
          {!kept
            ? tx('daBatchNote')
            : fresh
              ? tx('daKeepSummary', { kept, fresh })
              : tx('daKeepOnly')}
        </p>
      </section>
      {r.offer.entries.map(({ direction, offer, reused }) => {
        const row = d.selected.find((x) => x.id === direction.target_id)
        if (!row) return null
        const { skill, model, instance, provider, cost, seconds } = offer.scope
        const amount = money(cost.currency, cost.amount_micros)
        const video = direction.action === 'motion'
        const source = row.layer ? 'daLayerOriginal' : 'daFirstFrame'
        const local =
          direction.action === 'layout'
            ? tx('daFixedTitle', { countItems: direction.variants.length })
            : tx('daNoInput')
        return (
          <section className="da-box" key={offer.id}>
            <button
              type="button"
              className="da-row-button"
              onClick={() => d.locate(row.id)}
              aria-current={row.id === d.focused?.id}
            >
              <Miniature row={row} />
              <span>
                <strong>
                  {name(row)} · {row.name}
                </strong>
                <small>
                  {skill && (skill.title ?? tx(stampedLabel(skill)))} ·{' '}
                  {reused ? tx('daKept') : cost.calls ? tx(source) : local}
                </small>
              </span>
            </button>
            {!!model && (
              <>
                <strong>
                  {model} · {instance}
                </strong>
                <small>
                  {[
                    provider,
                    video ? tx('seconds', { n: seconds }) : null,
                    amount
                      ? tx('daEstimated', { price: amount })
                      : tx(
                          cost.basis === 'metered'
                            ? 'daPerToken'
                            : 'daCostUnknown',
                        ),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
                <span>{tx('daCallPrompt')}</span>
                <p className="da-copy">{direction.variants[0].prompt}</p>
                {row.asset?.kind === 'video' && !video && (
                  <small>{tx('daFrameOnly')}</small>
                )}
              </>
            )}
            {direction.action === 'layout' &&
              direction.variants.map((v, i) => (
                <p className="da-copy" key={i}>
                  {v.caption}
                </p>
              ))}
            {direction.action === 'camera' && (
              <small>
                {tx('daZoom')} {direction.skill.controls.strength}%{' '}
                {direction.skill.controls.reverse && tx('daReverse')}{' '}
                {direction.skill.controls.mirror && tx('daMirror')}
              </small>
            )}
            {offer.scope.previous_unknown && (
              <small className="da-warning">{tx('daSuspended')}</small>
            )}
          </section>
        )
      })}
    </>
  )
}

export const blank: Consent = {
  accept_metered: false,
  accept_unknown: false,
  acknowledge_previous: false,
}
export function DirectorApproval({ d }: { d: Director }) {
  const tx = useText()
  const [consent, allow] = useState(blank)
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const id = window.setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const r = d.state.review
  if (!r) return null
  const { offer } = r
  const expires = offer.expires * 1000
  const time = new Intl.DateTimeFormat(getCurrentLanguage(), {
    hour: '2-digit',
    minute: '2-digit',
  }).format(expires)
  const fresh =
    r.kind === 'batch' && r.offer.entries.some((e) => e.reused)
      ? r.offer.entries.filter((e) => !e.reused).length
      : null
  const planning = r.kind === 'plan'
  const busy = d.write.isPending
  const outdated =
    r.kind === 'resume' &&
    (d.mission?.state !== 'paused' || d.mission.epoch !== r.mission.epoch)
  return (
    <>
      <div className="da-scroll">
        <div className="da-stack">
          {planning ? (
            <PlanRead d={d} goal={r.brief.goal} offer={r.offer} />
          ) : (
            <BatchRead d={d} />
          )}
          {offer.budget.unknown && (
            <p className="da-info">
              <Info />
              {tx('daUnknownHelp')}
            </p>
          )}
        </div>
      </div>
      <footer className="da-footer">
        <div className="da-kv">
          <strong>
            {tx(
              planning && d.scope.inspect_id
                ? 'vqEstimate'
                : planning
                  ? 'daPlanCost'
                  : 'daRunCost',
            )}
          </strong>
          <Cost budget={offer.budget} />
        </div>
        <small className="da-line">
          <Clock3 />
          {tx(
            outdated
              ? 'run_changed'
              : expires <= now
                ? 'daExpired'
                : 'daExpireAt',
            { time },
          )}
        </small>
        <Grant offer={offer} value={consent} onChange={allow} />
        <div className="da-buttons">
          <Button variant="outline" disabled={busy} onClick={d.cancel}>
            <ArrowLeft />
            {tx('daBack')}
          </Button>
          <Button
            loading={busy}
            disabled={busy || outdated || !permitted(offer, consent, now)}
            onClick={() => {
              if (permitted(offer, consent, Date.now())) d.submit(consent)
            }}
          >
            {planning ? <Send /> : <Check />}
            {fresh !== null
              ? fresh
                ? tx('daRenderFew', { fresh })
                : tx('daOpenKept')
              : tx(
                  planning
                    ? d.scope.inspect_id
                      ? d.scope.reframe
                        ? 'rfSend'
                        : 'vqSend'
                      : d.scope.arc?.auto_trial
                        ? 'sqAutoAsk'
                        : 'daAcceptPlan'
                    : r.kind === 'batch'
                      ? 'daAcceptRun'
                      : 'daResume',
                )}
          </Button>
        </div>
      </footer>
    </>
  )
}
