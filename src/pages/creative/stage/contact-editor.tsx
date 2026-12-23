import {
  ArrowRight,
  Crosshair,
  LockKeyhole,
  ScanLine,
  Sparkles,
  Unlink,
  TriangleAlert,
} from 'lucide-react'
import type { FootPlant, Grip } from '@/api/creative-contacts'
import type { PerformanceTake } from '@/api/creative-performance'
import { Button } from '@/components/ui/button'
import { useText, type Label } from '@/pages/creative/common'
import { useSession } from '@/pages/creative/session'
import {
  contactBlocks,
  chooseBlock,
  matching,
  moveTarget,
  namesForContact,
  pickContact,
  pinFree,
  type ContactBlock,
  type Effector,
} from '@/pages/creative/stage/contact-view'
import { NumberField } from '@/pages/creative/stage/fields'
import { bounds } from '@/pages/creative/stage/direction'
import { spanForGrip, updateContact } from '@/pages/creative/stage/motion-ops'
import type { Stage } from '@/pages/creative/stage/use-stage'
import {
  CaptureContact,
  StepEdits,
} from '@/pages/creative/stage/contact-actions'
import './contact-editor.css'

export function ContactWarning({ s }: { s: Stage }) {
  const tx = useText()
  const { scan, take } = s
  if (
    !take.contacts ||
    scan?.take !== take ||
    scan.asset !== s.source?.asset ||
    s.playing ||
    s.rest ||
    s.immersive
  )
    return null
  const items = scan.anchors
  if (!items) return null
  const order: Effector[] = ['L', 'R', 'grasp']
  const lane = order.sort(
    (a, b) => (items[b]?.mm ?? 0) - (items[a]?.mm ?? 0),
  )[0]
  const peak = items[lane]
  if (!peak || peak.mm <= 1) return null
  const text = tx('pgAnchorPeak', {
    part: tx(namesForContact[lane]),
    frame: peak.frame,
    mm: peak.mm.toFixed(1),
  })
  return (
    <button
      type="button"
      className="pg-anchor-alert"
      title={tx('pgAnchorLimits')}
      onClick={() => {
        const block = contactBlocks(take.contacts!, s.frames).find(
          (v) => v.lane === lane && v.start <= peak.frame && peak.frame < v.end,
        )
        if (block && !s.active && !s.audition && !s.compare)
          pickContact(s, block)
        s.pause()
        s.seek(peak.frame)
      }}
    >
      <TriangleAlert />
      <span>{text}</span>
      <Crosshair />
    </button>
  )
}
export function AnchorReport({ s }: { s: Stage }) {
  const tx = useText()
  if (!s.take.contacts) return null
  const scan =
    s.scan?.take === s.take && s.scan.asset === s.source?.asset
      ? s.scan
      : undefined
  const items = scan?.anchors
  if (!items)
    return s.eye === 'orbit' ? (
      <Button size="sm" variant="ghost" onClick={() => s.view('shot')}>
        <ScanLine />
        {tx('pgCheckShot')}
      </Button>
    ) : (
      <p className="pg-help">
        {tx(scan ? 'pgNoCheck' : s.playing ? 'pgCheckPause' : 'pgScanning')}
      </p>
    )
  const keys: Effector[] = ['L', 'R', 'grasp']
  if (!keys.some((k) => items[k])) return null
  return (
    <div className="pg-anchor-report" title={tx('pgAnchorHint')}>
      <div className="pg-row">
        <ScanLine />
        {tx('pgMaxGap')}
      </div>
      <div className="pg-gap-list">
        {keys.map((k) => {
          const v = items[k]
          if (!v) return null
          const part = tx(namesForContact[k])
          const gap = v.mm > 0 && v.mm < 0.01 ? '<0.01' : v.mm.toFixed(2)
          const value = tx('pgMillimeters', { value: gap })
          const label = tx('pgContactTime', { part, frame: v.frame })
          return (
            <button
              key={k}
              type="button"
              data-warn={v.mm > 1}
              title={
                label + ' · ' + tx('pgAnchorRow', { n: v.samples, mm: gap })
              }
              aria-label={label + ' · ' + value}
              onClick={() => {
                s.pause()
                s.seek(v.frame)
              }}
            >
              <span>{part}</span>
              <code>{value}</code>
            </button>
          )
        })}
      </div>
      {keys.some((k) => (items[k]?.mm ?? 0) > 1) && (
        <p className="pg-warning">{tx('pgAnchorLimits')}</p>
      )}
    </div>
  )
}

function StepOptions({
  s,
  point,
  all,
}: {
  s: Stage
  point: ContactBlock
  all: ContactBlock[]
}) {
  const tx = useText()
  const lanes: Effector[] = ['L', 'R', 'grasp']
  return (
    <fieldset className="pg-target-selector" aria-label={tx('pgChooseFoot')}>
      {lanes.map((lane) => {
        const group = all.filter((b) => b.lane === lane)
        if (!group.length) return null
        const hit = chooseBlock(group, undefined, s.frame)
        const active = lane === point.lane
        const name = tx(namesForContact[lane])
        return (
          <button
            key={lane}
            type="button"
            aria-pressed={active}
            data-effector={lane}
            onClick={() => pickContact(s, hit)}
          >
            <i />
            {name}
            {!pinFree(s.take, lane) && <LockKeyhole />}
          </button>
        )
      })}
    </fieldset>
  )
}

type Field = {
  key: Label
  value: number
  low: number
  high: number
  apply: (v: number) => void
  unit?: string
  axis?: string
}
function Fields({
  fields,
  disabled,
  s,
}: {
  fields: Field[]
  disabled: boolean
  s: Stage
}) {
  const tx = useText()
  return (
    <div className="pg-contact-fields" data-axes={!!fields[0]?.axis}>
      {fields.map(({ key, low, high, value, apply, unit, axis }) => {
        const label = axis ? tx('pgMoveAxis', { part: tx(key), axis }) : tx(key)
        return (
          <div key={label}>
            <span>{axis ?? label}</span>
            <NumberField
              value={value}
              min={low}
              max={high}
              label={label}
              unit={unit}
              disabled={disabled || low >= high}
              pause={s.pause}
              commit={apply}
            />
          </div>
        )
      })}
    </div>
  )
}
type Patch = Partial<Grip & FootPlant>
type Edit = {
  s: Stage
  point: ContactBlock
  disabled: boolean
  change: (patch: Patch) => void
  edit: (fn: (v: PerformanceTake) => PerformanceTake) => void
}
function Feet({ s, point, disabled, change, edit }: Edit) {
  const tx = useText()
  const fl = s.take.contacts?.floor
  const { lane, index } = point
  if (!fl || lane === 'grasp') return null
  const row = fl[lane],
    a = row[index],
    b = row[index + 1],
    prior = row[index - 1]
  const hasClock = !!s.take.contacts?.clock
  const blocks = contactBlocks(s.take.contacts!, s.frames)
  return (
    <>
      <div className="pg-foot-spans">
        {row.map((_, i) => {
          const step = blocks.find((b) => b.lane === lane && b.index === i)
          if (!step) return null
          const name = tx('pgPlantIndex', {
            foot: tx(namesForContact[lane]),
            n: i + 1,
          })
          const span = tx('pgPlantSpan', { from: step.start, to: step.end - 1 })
          return (
            <button
              key={i}
              type="button"
              title={span}
              aria-label={name + ' · ' + span}
              aria-pressed={matching(point, step)}
              onClick={() => pickContact(s, step)}
            >
              <code>
                {step.start}–{step.end - 1}
              </code>
            </button>
          )
        })}
      </div>
      <Fields
        s={s}
        disabled={disabled}
        fields={(
          [
            {
              key: 'pgFootYaw',
              value: a.yaw,
              low: -150,
              high: 150,
              unit: '°',
              apply: (yaw) => change({ yaw }),
            },
            {
              key: 'pgTravelUp',
              value: fl.clearance,
              low: 15,
              high: 180,
              unit: 'mm',
              apply: (clearance) =>
                edit((t) => updateContact(t, { floor: { ...fl, clearance } })),
            },
          ] satisfies Field[]
        ).filter((_, i) => !i || fl.L.length > 1 || fl.R.length > 1)}
      />
      <StepEdits s={s} point={point} disabled={disabled} />
      {!hasClock && (prior || b) && (
        <Fields
          s={s}
          disabled={disabled}
          fields={[
            {
              key: 'pgContactFrom',
              value: a.start,
              low: prior ? prior.end + 2 : 0,
              high: prior ? a.end - 1 : 0,
              apply: (start) => change({ start }),
            },
            {
              key: 'pgContactLast',
              value: a.end - 1,
              low: b ? a.start : a.end - 1,
              high: b ? b.start - 3 : a.end - 1,
              apply: (end) => change({ end: end + 1 }),
            },
          ]}
        />
      )}
    </>
  )
}
function Grasp({ s, disabled, change, point }: Edit) {
  const tx = useText(),
    { caps } = useSession()
  const c = s.take.contacts,
    g = c?.grasp
  if (!g || !c) return null
  if (point.gripState)
    return <span className="pg-help">{tx(point.gripState)}</span>
  const span = spanForGrip(s.take, s.subject.start)
  const delay = Math.min(6, g.end - g.lift - 1)
  const canDirect =
    span &&
    delay > 0 &&
    caps.planner &&
    s.source &&
    s.config &&
    bounds(s.take, 'pgRetime', s.lane, span).length > 0
  return (
    <>
      {!c.clock && (
        <>
          <h4>{tx('pgTimingOnly')}</h4>
          <Fields
            s={s}
            disabled={disabled}
            fields={[
              {
                key: 'pgOnset',
                value: g.start,
                low: 0,
                high: g.touch - 1,
                apply: (start) => change({ start }),
              },
              {
                key: 'pgTouch',
                value: g.touch,
                low: g.start + 1,
                high: g.lift - 1,
                apply: (touch) => change({ touch }),
              },
              {
                key: 'pgLiftOff',
                value: g.lift,
                low: g.touch + 1,
                high: g.end - 1,
                apply: (lift) => change({ lift }),
              },
              {
                key: 'pgReleaseEnd',
                value: g.end,
                low: g.lift + 1,
                high: s.frames - 1,
                apply: (end) => change({ end }),
              },
            ]}
          />
        </>
      )}
      {canDirect && (
        <Button
          size="sm"
          variant="secondary"
          disabled={!s.editable}
          onClick={() => {
            const text = tx('pgDelayPrompt', { n: delay })
            s.pause()
            s.mark({ id: s.id, ...span })
            s.revise({
              text,
              example: text,
              cue: undefined,
              target: 'pgRetime',
            })
            s.visit('pgAgent')
          }}
        >
          <Sparkles />
          {tx('pgDelay')}
          <ArrowRight />
        </Button>
      )}
      <p className="pg-help">{tx('pgGripExplainer')}</p>
    </>
  )
}

export function ContactEditor({ s }: { s: Stage }) {
  const tx = useText()
  const c = s.take.contacts
  const all = c ? contactBlocks(c, s.frames) : []
  const point = chooseBlock(all, s.anchors.point, s.frame)
  if (!c || !point)
    return (
      <>
        <CaptureContact s={s} />
        <p className="pg-help">
          {tx(c ? 'pgContactCrop' : s.frames > 144 ? 'pgFitLong' : 'pgNoTouch')}
        </p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => s.anchors.open('pgClips')}
        >
          {tx('pgClips')}
          <ArrowRight />
        </Button>
      </>
    )
  const { lane, index } = point
  const hand = lane === 'grasp'
  const item = lane === 'grasp' ? c.grasp : c.floor?.[lane][index]
  if (!item) return null
  const disabled = !s.editable || !!s.selected || !pinFree(s.take, lane)
  const edit: Edit['edit'] = (fn) => {
    if (disabled) return
    const next = fn(s.current)
    if (next === s.current) s.say('pgBadContact')
    else s.change(fn)
  }
  const change: Edit['change'] = (patch) =>
    edit((t) => moveTarget(t, point, patch))
  const form = { s, point, disabled, edit, change }
  const k = hand ? 'pgGripAt' : 'pgFootKey'
  const using = point.onset <= s.frame && s.frame <= point.release
  const position =
    point.gripState !== 'pgInHand' && point.gripState !== 'pgNoHoldSample'
  const axes: ('x' | 'y' | 'z')[] = 'y' in item ? ['x', 'y', 'z'] : ['x', 'z']
  const spot = { ...item, y: 'y' in item ? item.y : 0 }
  const values: Field[] = axes.map((axis) => ({
    key: k,
    axis: axis.toUpperCase(),
    low: axis === 'y' ? 600 : -2500,
    high: axis === 'y' ? 1900 : 2500,
    value: spot[axis],
    apply: (value) => change({ [axis]: value }),
  }))
  return (
    <>
      <StepOptions s={s} point={point} all={all} />
      <div className="pg-row">
        <h4 className="pg-ellip">{tx(hand ? 'pgFindGrip' : 'pgFloorTrack')}</h4>
        <div className="pg-push" />
        <Button
          size="sm"
          variant="ghost"
          aria-label={tx('pgSeekContact')}
          onClick={() => {
            pickContact(s, point)
            s.seek(point.onset)
          }}
        >
          <Crosshair />
          <code>
            {point.onset}–{point.release}
          </code>
        </Button>
      </div>
      {disabled && <p className="pg-help">{tx('pgEditFull')}</p>}
      {c.clock && <p className="pg-help">{tx('pgContactCrop')}</p>}
      <div className="pg-target-sheet" key={lane + index}>
        {position && (
          <>
            <h4>{tx('pgMetricAxis', { part: tx(k) })}</h4>
            <Fields s={s} fields={values} disabled={disabled} />
          </>
        )}
        {hand ? <Grasp {...form} /> : <Feet {...form} />}
        {!disabled && using && position && !s.compare && (
          <p className="pg-help">{tx('pgContactDrag')}</p>
        )}
      </div>
      <AnchorReport s={s} />
      <CaptureContact s={s} />
      <Button
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={() => {
          s.pause()
          edit((t) =>
            updateContact(
              t,
              hand ? { grasp: undefined } : { floor: undefined },
            ),
          )
          s.anchors.open('pgTouches')
        }}
      >
        <Unlink />
        {tx(hand ? 'pgDetachHold' : 'pgDetachFloor')}
      </Button>
    </>
  )
}
