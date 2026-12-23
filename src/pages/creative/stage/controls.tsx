import { Diamond, LockKeyhole, LockKeyholeOpen, RotateCcw } from 'lucide-react'
import type { ReactNode } from 'react'
import {
  controls,
  joints,
  type Channel,
  type Binding,
  type PerformanceTake,
} from '@/api/creative-performance'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { Tool, useText } from '@/pages/creative/common'
import { useSession } from '@/pages/creative/session'
import { NumberField, Menu } from '@/pages/creative/stage/fields'
import { at, rowAt, pin } from '@/pages/creative/stage/curves'
import {
  actors,
  channelsOf,
  groupOf,
  jointName,
  laneName,
  optics,
  unit,
  writable,
} from '@/pages/creative/stage/axes'
import { pickContact } from '@/pages/creative/stage/contact-view'
import type { Stage } from '@/pages/creative/stage/use-stage'

type Props = { s: Stage }
function Tuner({
  s,
  label,
  id,
  value,
  min,
  max,
  suffix,
  write,
  disabled,
  select,
  children,
}: Props & {
  label: string
  id: string
  value: number
  min: number
  max: number
  suffix: string
  write: (value: number, group?: string) => void
  disabled: boolean
  select?: () => void
  children?: ReactNode
}) {
  const { store } = useSession()
  const n = Math.round(value)
  const focus = () => {
    s.pause()
    select?.()
  }
  return (
    <div className="pg-tuner" data-tracked={id === s.lane}>
      <div className="pg-row">
        {select ? (
          <button type="button" onClick={focus}>
            {label}
          </button>
        ) : (
          <span>{label}</span>
        )}
        <div className="pg-push" />
        {children}
        <NumberField
          label={label}
          min={min}
          max={max}
          value={n}
          unit={suffix}
          commit={(v) => write(v)}
          disabled={disabled}
          pause={focus}
        />
      </div>
      <Slider
        className="pg-tuning-slider"
        min={min}
        max={max}
        value={[n]}
        aria-label={label}
        aria-valuetext={n + suffix}
        disabled={disabled}
        onPointerDown={focus}
        onFocus={focus}
        onValueChange={([v]) => {
          if (v !== n) write(v, 'tune-' + id)
        }}
        onValueCommit={() => store.setState({ group: null })}
      />
    </div>
  )
}
function Acting({ s, lane }: Props & { lane: Channel }) {
  const tx = useText(),
    name = tx(laneName(lane)),
    [min, max] = controls[lane]
  const fixed = s.take.pins.includes(lane)
  const key =
    rowAt(s.take, lane, s.frame)?.some((k) => k.frame === s.frame) ?? false
  const disabled = !s.armed || !writable(s.take, [lane], s.selected).length
  return (
    <Tuner
      s={s}
      id={lane}
      label={name}
      select={() => s.track(lane)}
      value={at(s.take, lane, s.frame)}
      min={min}
      max={max}
      suffix={unit(lane)}
      disabled={disabled}
      write={(v, g) => s.pose({ [lane]: v }, g)}
    >
      <Tool
        label={tx(fixed ? 'pgUnpin' : 'pgPin') + ' · ' + name}
        active={fixed}
        disabled={!s.editable}
        onClick={() => {
          s.track(lane)
          s.change((t) => pin(t, lane))
        }}
      >
        {fixed ? <LockKeyhole /> : <LockKeyholeOpen />}
      </Tool>
      <Tool
        label={tx(key ? 'pgDropKey' : 'pgKey') + ' · ' + name}
        disabled={disabled}
        active={key}
        onClick={() => {
          s.track(lane)
          s.toggleKey(lane)
        }}
      >
        <Diamond fill={key ? 'currentColor' : 'none'} />
      </Tool>
    </Tuner>
  )
}

function Settings({ s }: Props) {
  const tx = useText()
  const sets = {
    terrace: 'pgTerrace',
    cyclorama: 'pgCyclorama',
    eclipse: 'pgEclipse',
  } as const
  const props = {
    left: 'pgLeft',
    right: 'pgRight',
    free: 'pgFree',
    off: 'pgOff',
  } as const
  const off = !s.editable || !!s.selected
  return (
    <div className="pg-setting">
      <span>{tx('pgSet')}</span>
      <Menu
        label={tx('pgSet')}
        value={s.take.set}
        items={['terrace', 'cyclorama', 'eclipse'] as const}
        format={(v) => tx(sets[v])}
        disabled={off}
        onChange={(set) => s.change((t) => ({ ...t, set }))}
      />
      <span>{tx('pgProp')}</span>
      <Menu
        label={tx('pgProp')}
        value={s.take.prop}
        items={['left', 'right', 'free', 'off'] as const}
        format={(v) => tx(props[v])}
        disabled={off || !!s.take.contacts?.grasp}
        onChange={(prop) => s.change((t) => ({ ...t, prop }))}
      />
      {s.take.contacts?.grasp && (
        <button
          type="button"
          className="pg-link-grip"
          onClick={() => pickContact(s, { lane: 'grasp', index: 0 })}
        >
          {tx('pgEditHold')}
        </button>
      )}
    </div>
  )
}
export function Tracks({ s }: Props) {
  const tx = useText(),
    camera = s.page === 'pgCamera',
    tabs = camera ? optics : actors
  const picked = groupOf(s.lane),
    group = tabs.includes(picked) ? picked : camera ? 'pgFraming' : 'pgArmL'
  const items = channelsOf(group)
  const outside = s.editable && !s.armed ? s.selected : null
  const conflict = items.some(
    (c) =>
      !s.take.pins.includes(c) && !writable(s.take, [c], s.selected).length,
  )
  return (
    <>
      <div className="pg-row pg-track-tabs">
        {camera ? (
          <div className="pg-switch">
            {optics.map((g) => (
              <button
                type="button"
                key={g}
                aria-pressed={group === g}
                onClick={() => s.track(channelsOf(g)[0])}
              >
                {tx(g)}
              </button>
            ))}
          </div>
        ) : (
          <Menu
            label={tx('pgChannelGroup')}
            items={actors}
            format={tx}
            value={group}
            onChange={(g) => s.track(channelsOf(g)[0])}
          />
        )}
        <div className="pg-push" />
        <code>{tx('pgFrame', { n: s.frame })}</code>
      </div>
      {camera && <Settings s={s} />}
      {outside ? (
        <Button
          size="sm"
          variant="outline"
          onClick={() => s.seek(outside.start)}
        >
          {tx('pgMove')}
        </Button>
      ) : (
        <p className="pg-help">
          {tx(
            conflict
              ? 'performance_overlap'
              : !camera
                ? 'pgHandleHint'
                : s.eye === 'orbit'
                  ? 'pgBehind'
                  : 'pgGuideKey',
          )}
        </p>
      )}
      {items.map((k) => (
        <Acting key={k} s={s} lane={k} />
      ))}
    </>
  )
}

const bindNames = {
  x: 'pgJointX',
  y: 'pgJointY',
  z: 'pgJointZ',
  influence: 'pgInfluence',
} as const
const neutral: Binding = { x: 0, y: 0, z: 0, influence: 0 }
export function Rig({ s }: Props) {
  const tx = useText(),
    joint = s.joint,
    bind = s.take.bind[joint] ?? neutral
  const off = !s.editable || !!s.selected
  function write(patch: Partial<Binding>, group?: string) {
    s.change((t) => {
      const next = { ...t.bind }
      const value = { ...(next[joint] ?? neutral), ...patch }
      if (Object.values(value).some(Number)) next[joint] = value
      else delete next[joint]
      return { ...t, bind: next }
    }, group)
  }
  return (
    <>
      <div className="pg-row">
        <Menu
          items={joints}
          label={tx('pgJoint')}
          format={(j) => tx(jointName(j))}
          onChange={s.select}
          value={joint}
        />
        <div className="pg-push" />
        <Tool
          label={tx('pgZero')}
          onClick={() => write(neutral)}
          disabled={off || !s.take.bind[joint]}
        >
          <RotateCcw />
        </Tool>
      </div>
      <div className="pg-switch pg-rig-pose">
        {([false, true] as const).map((b) => (
          <button
            key={String(b)}
            type="button"
            aria-pressed={s.rest === b}
            onClick={() => {
              s.pause()
              s.bind(b)
            }}
          >
            {tx(b ? 'pgRest' : 'pgPose')}
          </button>
        ))}
      </div>
      <div className="pg-row">
        <h4>{tx('pgBinding')}</h4>
        <div className="pg-push" />
        <code>mm</code>
      </div>
      {(['x', 'y', 'z'] as const).map((k) => (
        <Tuner
          key={joint + k}
          s={s}
          id={joint + k}
          label={tx(bindNames[k])}
          value={bind[k]}
          min={-30}
          max={30}
          suffix="mm"
          disabled={off}
          write={(v, g) => write({ [k]: v }, g)}
        />
      ))}
      <div className="pg-row">
        <h4>{tx('pgWeight')}</h4>
        <div className="pg-push" />
        <Switch
          size="sm"
          aria-label={tx('pgWeight')}
          checked={s.guides === 'weight'}
          onCheckedChange={(v) => s.guide(v ? 'weight' : 'skeleton')}
        />
      </div>
      <Tuner
        key={joint}
        s={s}
        id={joint + '-bias'}
        label={tx('pgInfluence')}
        value={bind.influence}
        min={-80}
        max={80}
        suffix=""
        disabled={off}
        write={(v, g) => {
          s.guide('weight')
          write({ influence: v }, g)
        }}
      />
      <p className="pg-help">{tx('pgReweight')}</p>
    </>
  )
}
const shape = [
  ['height', 90, 112, 'pgHeight'],
  ['shoulders', 84, 116, 'pgShoulder'],
  ['face', 88, 112, 'pgFace'],
  ['hair', 60, 130, 'pgHair'],
] as const
const palette = { jade: 'pgJade', ivory: 'pgIvory', plum: 'pgPlum' } as const
export function Wardrobe({ s }: Props) {
  const tx = useText(),
    off = !s.editable || !!s.selected,
    look = s.take.look
  const cast = s.config?.cast ?? []
  const items = Array.from(new Set([s.take.rig, ...cast.map((c) => c.rig)]))
  function write(patch: Partial<PerformanceTake['look']>, g?: string) {
    s.change((t) => ({ ...t, look: { ...t.look, ...patch } }), g)
  }
  return (
    <>
      <div className="pg-setting">
        <span>{tx('pgOrigin')}</span>
        <Menu
          label={tx('pgOrigin')}
          items={items}
          value={s.take.rig}
          disabled={off || items.length < 2}
          format={(v) => v}
          onChange={(rig) => s.change((t) => ({ ...t, rig }))}
        />
        <span>{tx('pgDye')}</span>
        <Menu
          label={tx('pgDye')}
          items={['jade', 'ivory', 'plum'] as const}
          value={look.palette}
          disabled={off}
          format={(p) => tx(palette[p])}
          onChange={(palette) => write({ palette })}
        />
      </div>
      <h4>{tx('pgParts')}</h4>
      {(['armor', 'scarf'] as const).map((k) => (
        <div key={k} className="pg-row">
          <span>{tx(k === 'armor' ? 'pgArmor' : 'pgScarf')}</span>
          <div className="pg-push" />
          <Switch
            aria-label={tx(k === 'armor' ? 'pgArmor' : 'pgScarf')}
            checked={look[k]}
            size="sm"
            disabled={off}
            onCheckedChange={(v) => write({ [k]: v })}
          />
        </div>
      ))}
      <h4>{tx('pgProportions')}</h4>
      {shape.map(([k, min, max, label]) => (
        <Tuner
          key={k}
          id={k}
          s={s}
          label={tx(label)}
          value={look[k]}
          min={min}
          max={max}
          suffix="%"
          disabled={off}
          write={(v, g) => write({ [k]: v }, g)}
        />
      ))}
    </>
  )
}
