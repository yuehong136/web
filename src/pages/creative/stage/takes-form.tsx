import { useState } from 'react'
import { ArrowLeft, ChevronRight, SplitSquareHorizontal } from 'lucide-react'
import { pending } from '@/api/creative-jobs'
import type { Footing, Takes, TakeSource } from '@/api/creative-takes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Problem, Tool, useText } from '@/pages/creative/common'
import { isDirty } from '@/pages/creative/desk'
import { SaveFirst } from '@/pages/creative/receipts'
import { useDesk, useJobs, useSession } from '@/pages/creative/session'
import { Menu, NumberField } from '@/pages/creative/stage/fields'
import { names } from '@/pages/creative/stage/motion-card'
import {
  acting,
  canSample,
  currentMove,
  footing,
  moveChoices,
  moveFor,
  plainMove,
  styles,
  walks,
  type Move,
  type StyleName,
} from '@/pages/creative/stage/takes'
import type { Stage } from '@/pages/creative/stage/use-stage'
import type { Submit } from '@/pages/creative/stage/use-submission'
import './takes.css'

const order = ['calm', 'urgent'] as const satisfies readonly StyleName[]
const titles = {
  calm: ['pgTakeCalm', 'pgTakeCalmNote'],
  urgent: ['pgTakeUrgent', 'pgTakeUrgentNote'],
} as const

export function TakesEntry({ s, open }: { s: Stage; open: () => void }) {
  const tx = useText()
  const { caps } = useSession()
  const choices = moveChoices(s.current)
  if (!caps.planner || !s.config || !s.source || !choices.length) return null
  return (
    <button
      type="button"
      className="pg-study"
      disabled={s.locked}
      onClick={open}
    >
      <SplitSquareHorizontal />
      <span>
        <strong>{tx('pgTakes')}</strong>
        <small>{tx('pgTakesTip')}</small>
      </span>
      <ChevronRight />
    </button>
  )
}

export function TakesForm({
  s,
  submit,
  close,
}: {
  s: Stage
  submit: Submit
  close: () => void
}) {
  const tx = useText()
  const { data } = useSession()
  const recent = useJobs()
  const dirty = useDesk(isDirty)
  const choices = moveChoices(s.current)
  const [picked, pick] = useState<Move['action']>()
  const [base, shape] = useState(plainMove)
  const [feet, stand] = useState<Footing>(() => footing(s.current))
  const [from, draw] = useState<TakeSource>('sequence')
  const [method, assign] = useState('')
  const [text, write] = useState(() =>
    order.map((style) => ({
      label: tx(titles[style][0]),
      strength: styles[style].strength,
    })),
  )
  const action =
    picked && choices.includes(picked)
      ? picked
      : currentMove(s.current, choices)
  const methods =
    s.config?.choices.filter((c) => c.rigs.includes(s.current.rig)) ?? []
  const skill = method
    ? methods.find((c) => c.pin.version_id === method)
    : methods[0]
  const kept = !!s.current.contacts?.floor
  const steps = kept ? feet : 'new'
  const walk = !!action && walks(action)
  const sampled = canSample(s.current, action, s.config?.locomotion)
  const intent = sampled ? from : 'sequence'
  const labels = text.map((t) => t.label.trim())
  const busy = recent.data?.some((j) => j.kind === 'plan' && pending(j))
  const off =
    s.locked ||
    !s.saved ||
    dirty ||
    busy ||
    recent.isPending ||
    recent.isError ||
    labels.some((v) => !v) ||
    labels[0] === labels[1]
  const version = (i: 0 | 1) =>
    acting(
      s.current,
      order[i],
      { label: labels[i], note: tx(titles[order[i]][1]) },
      text[i].strength,
    )
  const body: Takes | null =
    !off && action && skill && s.source
      ? {
          revision_id: data.revision.id,
          clip_id: s.id,
          asset: s.source.asset,
          pin: skill.pin,
          source: s.current,
          intent,
          feet: steps,
          move: moveFor(s.current, action, base),
          versions: [version(0), version(1)],
        }
      : null
  const source = (next: TakeSource) => {
    draw(next)
    // Authored steps have another rhythm than the walking model.
    stand(next === 'locomotion' ? 'new' : footing(s.current))
  }
  const change = (i: number, patch: Partial<(typeof text)[number]>) =>
    write((old) => old.map((t, n) => (n === i ? { ...t, ...patch } : t)))
  return (
    <>
      <div className="pg-row">
        <Tool label={tx('pgClips')} onClick={close}>
          <ArrowLeft />
        </Tool>
        <h4 className="pg-ellip">{tx('pgTakes')}</h4>
        <span className="pg-push" />
        <code>{tx('pgFrames', { n: s.frames })}</code>
      </div>
      <p className="pg-help">
        {tx(intent === 'locomotion' ? 'pgTakesInfoWalk' : 'pgTakesInfo')}
      </p>
      <div className="pg-setting">
        <span>{tx('pgTakeMove')}</span>
        {action && (
          <Menu
            label={tx('pgTakeMove')}
            value={action}
            items={choices}
            format={(k) => tx(names[k])}
            onChange={(next) => {
              pick(next)
              if (from === 'locomotion' && !walks(next)) source('sequence')
            }}
          />
        )}
        {sampled && (
          <>
            <span>{tx('pgTakeSource')}</span>
            <Menu
              label={tx('pgTakeSource')}
              value={intent}
              items={['sequence', 'locomotion'] as const}
              format={(k) =>
                tx(k === 'sequence' ? 'pgTakePreset' : 'pgTakeKimodo')
              }
              onChange={source}
            />
          </>
        )}
        <span>{tx('pgTakeFeet')}</span>
        <Menu
          label={tx('pgTakeFeet')}
          value={steps}
          items={kept ? (['source', 'new'] as const) : (['new'] as const)}
          format={(k) =>
            tx(k === 'source' ? 'pgTakeFeetSource' : 'pgTakeFeetNew')
          }
          onChange={stand}
        />
        {walk && steps === 'new' && (
          <>
            <span>{tx('pgLead')}</span>
            <Menu
              label={tx('pgLead')}
              value={base.lead}
              items={['L', 'R'] as const}
              format={(v) => tx(v === 'L' ? 'pgPlantL' : 'pgPlantR')}
              onChange={(lead) => shape({ ...base, lead })}
            />
            <span>{tx('pgTravel')}</span>
            <NumberField
              label={tx('pgTravel')}
              value={base.travel_cm}
              min={24}
              max={118}
              unit="cm"
              commit={(travel_cm) => shape({ ...base, travel_cm })}
            />
          </>
        )}
        {methods.length > 1 && (
          <>
            <span>{tx('pgUserStep')}</span>
            <Menu
              label={tx('pgUserStep')}
              value={skill?.pin.version_id ?? ''}
              items={methods.map((c) => c.pin.version_id)}
              format={(id) =>
                methods.find((c) => c.pin.version_id === id)?.name ?? ''
              }
              onChange={assign}
            />
          </>
        )}
      </div>
      {order.map((style, i) => (
        <section className="pg-take" key={style}>
          <div className="pg-take-style">
            <b>{i ? 'B' : 'A'}</b>
            <Input
              inputSize="sm"
              value={text[i].label}
              maxLength={24}
              aria-label={tx('pgTakeName', { side: i ? 'B' : 'A' })}
              onChange={(e) => change(i, { label: e.currentTarget.value })}
            />
            <NumberField
              label={tx('pgStrength') + ' · ' + (i ? 'B' : 'A')}
              value={text[i].strength}
              min={55}
              max={120}
              unit="%"
              commit={(strength) => change(i, { strength })}
            />
          </div>
          <p className="pg-help">{tx(titles[style][1])}</p>
        </section>
      ))}
      {!skill && <Problem reason="performance_skill_changed" />}
      <SaveFirst save={s.save} />
      {busy && <output>{tx('job_busy')}</output>}
      <Problem reason={recent.error ?? submit.error} />
      <Button
        size="sm"
        disabled={!body || submit.pending}
        loading={submit.pending}
        onClick={() => {
          s.pause()
          if (body) submit.send({ kind: 'takes', body })
        }}
      >
        <SplitSquareHorizontal />
        {tx(
          body && submit.same({ kind: 'takes', body })
            ? 'pgRetrySame'
            : 'pgTakesMake',
        )}
      </Button>
      <p className="pg-help">
        {tx(intent === 'locomotion' ? 'pgTakesFreeWalk' : 'pgTakesFree')}
      </p>
    </>
  )
}
