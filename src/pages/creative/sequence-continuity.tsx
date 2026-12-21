import { useState } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Focus,
  Layers,
  Plus,
  ShieldCheck,
} from 'lucide-react'
import type { Correction } from '@/api/creative-continuity'
import type { Look } from '@/api/creative-script'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectItem,
  SelectValue,
} from '@/components/ui/select'
import { Tool, useText } from './common'
import { LookEditor, lookNames, type LookEdit } from './look-editor'
import { LookImage } from './look-image'
import { Miniature } from './director-strip'
import { pinsAtCapacity } from './scene-edits'
import { useTimeline } from './session'
import { timecode } from './timeline'
import type { Atlas, Cast, Seat } from './sequence-model'
import type { Director } from './use-director'
import styles from './scene-looks.css?inline'

type Props = { map: Atlas; seat: Seat; cast: Cast; d: Director }
function Version({
  cast,
  look,
  here,
}: {
  cast: Cast
  look: Look
  here?: boolean
}) {
  const tx = useText()
  return (
    <div className="sq-version">
      <LookImage role={cast.role} look={look} />
      <div>
        <small>
          {tx(here ? 'lookHere' : 'sqLatest')} ·{' '}
          {tx('vLabel', { n: cast.role.versions.indexOf(look) + 1 })}
        </small>
        <strong>{look.name}</strong>
        {look.note && <p>{look.note}</p>}
      </div>
    </div>
  )
}

function Repair({ map, cast, d, seat }: Props) {
  const tx = useText()
  const [all, toggle] = useState(false)
  const [reason, set] = useState('')
  const { clip } = seat
  const { role, latest, uses } = cast
  const use = uses.get(seat.index)
  const pin = clip.script?.pins.find((p) => p.role_id === role.id)
  const selected = use
    ? map.items.filter((c) => {
        const item = uses.get(c.index)
        return (
          !c.clip.locked &&
          item?.status === 'stale' &&
          item.version === use.version
        )
      })
    : map.items.filter(
        (c) =>
          d.scope.targets.includes(c.clip.id) &&
          !uses.has(c.index) &&
          !c.clip.locked &&
          !pinsAtCapacity(c.clip),
      )
  const blocked = clip.locked || pinsAtCapacity(clip, role.id)
  const action = !!(use?.status === 'stale' || !use)
  const targets = all ? selected.map((c) => c.clip.id) : [clip.id]
  const send = (action: Correction['action']) =>
    d.correct({
      action,
      targets,
      revision_id: d.scope.revision_id,
      role_id: role.id,
      version_id: use?.version ?? latest.id,
      reason: action === 'exception' ? reason.trim() : '',
    })
  const look = role.versions.find((v) => v.id === pin?.version_id)
  return (
    <div className="sq-repair da-section">
      <div className="da-line">
        <strong>
          {tx('sqShot', { n: seat.index + 1 })} · {seat.title}
        </strong>
        <small>
          {tx(
            !use
              ? 'sqDetached'
              : use.status === 'current'
                ? 'sqCurrent'
                : use.status === 'exception'
                  ? 'sqException'
                  : 'sqOld',
          )}
        </small>
      </div>
      {look && look !== latest && <Version cast={cast} look={look} here />}
      <Version cast={cast} look={latest} />
      {pin?.exception && (
        <div className="da-info">
          <ShieldCheck />
          <p>{pin.exception}</p>
        </div>
      )}
      {use?.change && <small>{tx('sqChangeInfo')}</small>}
      {action &&
        (blocked ? (
          <small>
            {tx(clip.locked ? 'placement_locked' : 'scopeOverflow', { n: 24 })}
          </small>
        ) : (
          <>
            <small>{tx(use ? 'sqOnlyPins' : 'sqAttachHint')}</small>
            {selected.some((c) => c !== seat) && (
              <Label className="da-check">
                <Checkbox
                  checked={all}
                  onCheckedChange={(yes) => toggle(yes === true)}
                />
                <span>
                  {tx(use ? 'sqAllVersion' : 'sqAttachAll', {
                    n: selected.length,
                  })}
                </span>
              </Label>
            )}
            {use && (
              <Input
                aria-label={tx('sqWhy')}
                placeholder={tx('sqWhyHint')}
                maxLength={160}
                value={reason}
                onChange={(e) => set(e.target.value)}
              />
            )}
            <div className="da-buttons">
              {use && (
                <Button
                  variant="outline"
                  disabled={!reason.trim() || d.write.isPending}
                  onClick={() => send('exception')}
                >
                  {tx('sqKeep')}
                </Button>
              )}
              <Button
                disabled={d.write.isPending || !targets.length}
                onClick={() => send(use ? 'align' : 'attach')}
              >
                {tx(use ? 'sqApply' : 'sqAttach')} · {targets.length}
                <ArrowRight />
              </Button>
            </div>
          </>
        ))}
    </div>
  )
}

function Trail({
  map,
  cast,
  seat,
  jump,
}: {
  map: Atlas
  cast: Cast
  seat: Seat
  jump: (at: number) => void
}) {
  const tx = useText()
  const hits = Array.from(cast.uses.values())
  let first = hits.findIndex((c) => c.index >= seat.index)
  if (first < 0) first = hits.length
  const begin = Math.max(0, Math.min(hits.length - 5, first - 2))
  const prev = hits[first - 1],
    next = hits[hits[first]?.index === seat.index ? first + 1 : first]
  return (
    <div className="da-section">
      <div className="da-title">
        <strong>
          {hits.length ? tx('sqUses', { n: hits.length }) : tx('sqNoUses')}
        </strong>
        <div className="da-line">
          <Tool
            label={tx('sqLastHere')}
            disabled={!prev}
            onClick={() => jump(prev.index)}
          >
            <ChevronLeft />
          </Tool>
          <Tool
            label={tx('sqNextHere')}
            disabled={!next}
            onClick={() => jump(next.index)}
          >
            <ChevronRight />
          </Tool>
        </div>
      </div>
      <div className="sq-appearances">
        {hits.slice(begin, begin + 5).map((u) => {
          const item = map.items[u.index]
          return (
            <button
              type="button"
              key={item.clip.id}
              onClick={() => jump(u.index)}
              aria-current={u.index === seat.index}
            >
              {item.row ? <Miniature row={item.row} /> : <Layers />}
              <span>
                <strong>
                  {tx('sqScene', { n: u.scene + 1 })} · {item.title}
                </strong>
                <small>
                  {u.gap ? tx('sqGap', { n: u.gap }) + ' · ' : ''}
                  {timecode(item.start)}
                </small>
              </span>
              <span data-state={u.status}>
                {tx('vLabel', {
                  n:
                    cast.role.versions.findIndex((v) => v.id === u.version) + 1,
                })}
                <small>
                  {tx(
                    u.status === 'stale'
                      ? 'sqOld'
                      : u.status === 'exception'
                        ? 'sqException'
                        : u.change
                          ? 'sqChanged'
                          : 'sqCurrent',
                  )}
                </small>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
export function ContinuityPanel({
  d,
  map,
  seat,
  cast,
  select,
  jump,
  track,
  setTrack,
}: Omit<Props, 'cast'> & {
  cast?: Cast
  select: (id: string) => void
  jump: (at: number) => void
  track: boolean
  setTrack: () => void
}) {
  const tx = useText()
  const [editor, open] = useState<LookEdit | null>(null)
  const close = () => open(null)
  const item = useTimeline().video[seat.index]
  const changes = map.items.filter((c) =>
    c.pins.some((p) => p.use.status === 'stale' || p.use.change),
  )
  const next = changes.find((c) => c.index > seat.index) ?? changes[0]
  return (
    <>
      <style>{styles}</style>
      <div className="da-scroll">
        <fieldset disabled={d.write.isPending} className="da-stack">
          <div className="da-title">
            <h3>
              {tx('lookOthers')} · {map.cast.length}
            </h3>
            <Button
              variant="ghost"
              size="sm"
              disabled={map.cast.length >= 256}
              onClick={() => open({})}
            >
              <Plus />
              {tx('lookAdd')}
            </Button>
          </div>
          {cast ? (
            <div className="da-section">
              <Select value={cast.role.id} onValueChange={select}>
                <SelectTrigger aria-label={tx('sqSelectRole')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {map.cast.map((c) => (
                    <SelectItem key={c.role.id} value={c.role.id}>
                      {tx(lookNames[c.role.kind])} · {c.latest.name}
                      {c.stale ? ' · ' + tx('sqTotal', { n: c.stale }) : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="da-line">
                <Button
                  variant={track ? 'secondary' : 'outline'}
                  size="sm"
                  aria-pressed={track}
                  onClick={setTrack}
                >
                  <Focus />
                  {tx(track ? 'sqTrackAll' : 'sqTrack')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={cast.role.versions.length >= 48}
                  onClick={() => open({ role: cast.role, from: cast.latest })}
                >
                  <CopyPlus />
                  {tx('lookNewVersion')}
                </Button>
              </div>
              <Repair
                key={cast.role.id + seat.clip.id}
                cast={cast}
                map={map}
                d={d}
                seat={seat}
              />
              <Trail map={map} cast={cast} seat={seat} jump={jump} />
              <small>{tx('sqLookIntro')}</small>
            </div>
          ) : (
            <div className="da-first">
              <Layers />
              <strong>{tx('sqLookEmpty')}</strong>
              <p>{tx('lookIntro')}</p>
            </div>
          )}
        </fieldset>
      </div>
      {next && (
        <footer className="da-footer">
          <Button
            variant="outline"
            disabled={d.write.isPending}
            onClick={() => {
              const pin = next.pins.find(
                (p) => p.use.status === 'stale' || p.use.change,
              )
              if (pin) select(pin.role.id)
              jump(next.index)
            }}
          >
            {tx('sqNextIssue')}
            <ArrowRight />
          </Button>
        </footer>
      )}
      {editor && (
        <LookEditor
          {...editor}
          close={close}
          done={close}
          item={item}
          preview={(document) => {
            close()
            d.previewLook(document, seat.clip.id)
          }}
        />
      )}
    </>
  )
}
