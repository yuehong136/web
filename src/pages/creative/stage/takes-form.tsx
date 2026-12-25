import { useState } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
} from 'lucide-react'
import type { GivenTakes } from '@/api/creative-takes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tool, useText } from '@/pages/creative/common'
import { useSession } from '@/pages/creative/session'
import { Menu, NumberField } from '@/pages/creative/stage/fields'
import { names } from '@/pages/creative/stage/motion-card'
import { walks } from '@/pages/creative/stage/motion-ops'
import { StopFields } from '@/pages/creative/stage/motion-options'
import { usePlanners } from '@/pages/creative/stage/planners'
import {
  acting,
  canSample,
  currentMove,
  gazeChoices,
  moveChoices,
  moveFor,
  plainMove,
  standsAt,
  styles,
  type Gaze,
  type Move,
  type StyleName,
} from '@/pages/creative/stage/takes'
import { AskTakes } from '@/pages/creative/stage/takes-ask'
import {
  BodyFields,
  OrderState,
  SkillField,
  useOrder,
  type Order,
} from '@/pages/creative/stage/takes-order'
import type { Stage } from '@/pages/creative/stage/use-stage'
import type { Submit } from '@/pages/creative/stage/use-submission'
import './takes.css'

const styled = ['calm', 'urgent'] as const satisfies readonly StyleName[]
const titles = {
  calm: ['pgTakeCalm', 'pgTakeCalmNote'],
  urgent: ['pgTakeUrgent', 'pgTakeUrgentNote'],
} as const
const gazeNames = {
  early: 'pgGazeEarly',
  stop: 'pgGazeStop',
  late: 'pgGazeLate',
} as const satisfies Record<Gaze, string>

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
  const planners = usePlanners()
  const order = useOrder(s)
  const [way, go] = useState<'ask' | 'give'>()
  const mode = way ?? (planners.data?.items.length ? 'ask' : 'give')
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
      <fieldset className="pg-direct-options" aria-label={tx('pgTakesWay')}>
        <button
          type="button"
          aria-pressed={mode === 'ask'}
          onClick={() => go('ask')}
        >
          <Sparkles />
          {tx('pgTakesAsk')}
        </button>
        <button
          type="button"
          aria-pressed={mode === 'give'}
          onClick={() => go('give')}
        >
          <SlidersHorizontal />
          {tx('pgTakesGive')}
        </button>
      </fieldset>
      {/* Wait for the models, so the form never changes under a finger. */}
      {planners.isLoading && !way ? (
        <output>{tx('loading')}</output>
      ) : mode === 'ask' ? (
        <AskTakes s={s} order={order} submit={submit} />
      ) : (
        <GiveTakes s={s} order={order} submit={submit} />
      )}
    </>
  )
}

function GiveTakes({
  s,
  order,
  submit,
}: {
  s: Stage
  order: Order
  submit: Submit
}) {
  const tx = useText()
  const choices = moveChoices(s.current)
  const [picked, pick] = useState<Move['action']>()
  const [base, shape] = useState(plainMove)
  const [text, write] = useState(() =>
    styled.map((style) => ({
      label: tx(titles[style][0]),
      strength: styles[style].strength,
      gaze: 'stop' as Gaze,
    })),
  )
  const action =
    picked && choices.includes(picked)
      ? picked
      : currentMove(s.current, choices)
  const walk = !!action && walks(action)
  const sampled = canSample(s.current, action, s.config?.locomotion)
  const intent = sampled ? order.from : 'sequence'
  const labels = text.map((t) => t.label.trim())
  const named = labels.every(Boolean) && labels[0] !== labels[1]
  const real = intent === 'locomotion'
  const move = action && moveFor(s.current, action, base, order.steps, real)
  const home = move && standsAt(s.current, move, order.steps, real)
  const looks = action === 'approach' ? gazeChoices(s.frames, home) : []
  const gazeOf = (i: number) =>
    looks.includes(text[i].gaze) ? text[i].gaze : 'stop'
  const version = (i: 0 | 1) => {
    const gaze = gazeOf(i)
    return {
      ...acting(
        s.current,
        styled[i],
        { label: labels[i], note: tx(titles[styled[i]][1]) },
        text[i].strength,
        home,
      ),
      ...(gaze === 'stop' ? {} : { gaze }),
    }
  }
  const placed = named ? order.place(intent) : null
  const body: GivenTakes | null =
    placed && move
      ? { ...placed, move, versions: [version(0), version(1)] }
      : null
  const change = (i: number, patch: Partial<(typeof text)[number]>) =>
    write((old) => old.map((t, n) => (n === i ? { ...t, ...patch } : t)))
  return (
    <>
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
              if (order.from === 'locomotion' && !walks(next))
                order.source('sequence')
            }}
          />
        )}
        <BodyFields order={order} intent={intent} sampled={sampled} />
        {walk && order.steps === 'new' && (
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
            <StopFields
              take={s.current}
              move={{ ...base, action }}
              sampled={real}
              onChange={(arrive) => shape({ ...base, arrive })}
            />
          </>
        )}
        <SkillField order={order} />
      </div>
      {styled.map((style, i) => (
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
          {!!looks.length && (
            <div className="pg-setting">
              <span>{tx('pgGazeWhen')}</span>
              <Menu
                label={tx('pgGazeWhen') + ' · ' + (i ? 'B' : 'A')}
                value={gazeOf(i)}
                items={looks}
                format={(k) => tx(gazeNames[k])}
                onChange={(gaze) => change(i, { gaze })}
              />
            </div>
          )}
        </section>
      ))}
      <OrderState s={s} order={order} submit={submit} />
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
