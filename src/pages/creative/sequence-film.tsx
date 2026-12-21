import { useState, useCallback, useMemo, useRef, useLayoutEffect } from 'react'
import {
  Check,
  GalleryHorizontal,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Eye,
  Focus,
  ImageOff,
  Layers,
  LockKeyhole,
  Plus,
  ScanLine,
  Search,
  Wind,
  X,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useText, Tool } from './common'
import { numberTag } from './direction'
import { timecode } from './timeline'
import { SequencePair } from './sequence-pair'
import { Miniature } from './director-strip'
import { hasFrames, roleOf, type Role } from './director-model'
import {
  arcSamples,
  filterSeats,
  choose,
  fillRange,
  withSamples,
  type Atlas,
  type Cast,
  type Seat,
} from './sequence-model'
import type { Director } from './use-director'
import type { MissionScope } from '@/api/creative-missions'

type Filter = 'all' | 'used' | 'flagged'
const perPage = 12
export type Browse = {
  filter: Filter
  query: string
  page: number
  track: boolean
}
export const clear: Browse = { filter: 'all', query: '', page: 0, track: false }
type Props = {
  map: Atlas
  d: Director
  seat: Seat
  cast?: Cast
  browse: Browse
  set: (change: Partial<Browse>) => void
  jump: (at: number) => void
  examine: (at: number, id?: string) => void
}

function Ruler({
  map,
  seat,
  scope,
  cast,
  jump,
}: Pick<Props, 'map' | 'seat' | 'cast' | 'jump'> & { scope: MissionScope }) {
  const tx = useText()
  const total = map.scenes.at(-1)!.end
  const pct = useCallback((n: number) => (n * 100) / total + '%', [total])
  const value =
    tx('sqShot', { n: seat.index + 1 }) +
    ' · ' +
    seat.title +
    ' · ' +
    timecode(seat.start)
  const track = useMemo(
    () =>
      map.items.map((item) => {
        const pin = cast?.uses.get(item.index)
        const change = item.pins.some((p) => p.use.status === 'stale')
        return (
          <g key={item.clip.id}>
            <rect
              x={pct(item.start)}
              y="9"
              width={pct(item.clip.frames)}
              height="17"
              rx="2"
              data-role={roleOf(scope, item.clip.id)}
            />
            {pin && (
              <rect
                className="sq-present"
                x={pct(item.start)}
                y="29"
                width={pct(item.clip.frames)}
                height="3"
              />
            )}
            {(change || pin?.change) && (
              <circle
                cx={pct(item.start + item.clip.frames / 2)}
                cy="17.5"
                r="3.5"
                data-check={change}
              />
            )}
          </g>
        )
      }),
    [map, scope, cast, pct],
  )
  return (
    <div className="sq-ruler">
      <div className="sq-tick">
        <b>{timecode(seat.start)}</b>
        <span>
          {tx('sqShot', { n: seat.index + 1 })} · {seat.title}
        </span>
        <small>{timecode(total)}</small>
      </div>
      <div className="sq-rail" title={tx('sqMapHint')}>
        <svg width="100%" height="38" aria-hidden="true">
          {track}
          <line x1={pct(seat.start)} x2={pct(seat.start)} y1="3" y2="36" />
          <circle cx={pct(seat.start)} cy="4" r="3" />
        </svg>
        <Input
          className="border-0 p-0"
          type="range"
          min={0}
          max={total - 1}
          value={seat.start}
          aria-label={tx('sqMap')}
          aria-valuetext={value}
          onKeyDown={(e) => {
            const step = ['ArrowRight', 'ArrowUp'].includes(e.key)
              ? 1
              : ['ArrowLeft', 'ArrowDown'].includes(e.key)
                ? -1
                : 0
            if (step) {
              e.preventDefault()
              if (map.items[seat.index + step]) jump(seat.index + step)
            }
          }}
          onChange={(e) => {
            const n = Number(e.target.value)
            const hit = map.items.find((c) => c.start + c.clip.frames > n)
            if (hit && hit !== seat) jump(hit.index)
          }}
        />
      </div>
    </div>
  )
}
function ShotTile({
  item,
  d,
  map,
  active,
  examine,
  cast,
}: Pick<Props, 'd' | 'map' | 'examine' | 'cast'> & {
  item: Seat
  active: boolean
}) {
  const tx = useText()
  const { clip, issue, index, row } = item
  const scene = map.scenes[item.scene]
  const s = d.scope,
    role = roleOf(s, clip.id)
  const pin =
    item.pins.find((p) => p.use.status === 'stale') ??
    item.pins.find((p) => p.role.id === cast?.role.id) ??
    item.pins[0]
  const version = pin?.role.versions.find((v) => v.id === pin.use.version)
  const [sampled, full] = [
    s.arc!.samples.includes(clip.id),
    s.arc!.samples.length >= arcSamples,
  ]
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (active && d.state.selectionRequest)
      ref.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [active, d.state.selectionRequest])
  function put(next: Role) {
    const scope = choose(s, map, [item], next)
    if (scope && !d.write.isPending) d.patch({ scope, focus: clip.id })
  }
  const next = role === 'edit' ? 'outside' : 'edit'
  const label = tx(next === 'edit' ? 'sqAdd' : 'sqRemove') + ' · ' + item.title
  const current = pin?.use.status
  return (
    <article
      ref={ref}
      className="sq-shot"
      data-role={role}
      data-current={active}
    >
      <button
        className="sq-pick"
        type="button"
        aria-label={tx('sqFocus', { title: item.title })}
        aria-current={active}
        onClick={() => d.patch({ focus: clip.id })}
      >
        {row ? (
          <Miniature row={row} />
        ) : (
          <span className="da-mini">
            <ImageOff />
          </span>
        )}
        <span className="sq-poster-info">
          <b>{numberTag(index + 1)}</b>
          <span>{timecode(clip.frames).slice(6)}</span>
        </span>
      </button>
      <div className="sq-shot-main">
        <div className="sq-shot-caption">
          <span
            title={[scene.episode, scene.title].filter(Boolean).join(' · ')}
          >
            {tx('sqSceneIndex', { n: numberTag(item.scene + 1) })}
            {scene.title && scene.title !== item.title
              ? ' · ' + scene.title
              : ''}
          </span>
          <strong title={item.title}>{item.title}</strong>
        </div>
        {pin ? (
          <button
            type="button"
            className="sq-pin"
            data-state={current}
            title={tx('sqReviewShot')}
            onClick={() => examine(index, pin.role.id)}
          >
            {current === 'exception' ? <Wind /> : <CircleDot />}
            <span>{version?.name}</span>
            {current !== 'current' && (
              <b>{tx(current === 'stale' ? 'sqOld' : 'sqException')}</b>
            )}
          </button>
        ) : (
          !!issue && <small>{tx(issue)}</small>
        )}
      </div>
      <div className="sq-decide">
        {issue ? (
          <button
            type="button"
            className="sq-no"
            title={tx(issue)}
            onClick={() => examine(index, pin?.role.id)}
          >
            {clip.locked ? <LockKeyhole /> : <Layers />}
            {tx(
              clip.locked
                ? 'sqLocked'
                : issue === 'continuity_stale'
                  ? 'sqOld'
                  : 'daOut',
            )}
          </button>
        ) : (
          <button
            type="button"
            className="sq-edit"
            aria-label={label}
            aria-pressed={role === 'edit'}
            title={label}
            disabled={!choose(s, map, [item], next)}
            onClick={() => put(next)}
          >
            {role === 'edit' ? <Check /> : <Plus />}
            {tx(role === 'edit' ? 'daEdit' : 'sqAdd')}
          </button>
        )}
        <Tool
          label={tx('sqRefTitle') + ' · ' + item.title}
          disabled={
            !row ||
            !choose(
              s,
              map,
              [item],
              role === 'reference' ? 'outside' : 'reference',
            )
          }
          active={role === 'reference'}
          onClick={() => put(role === 'reference' ? 'outside' : 'reference')}
        >
          <Eye />
        </Tool>
        {hasFrames(d.models, d.model) && (
          <Tool
            label={tx('sqSelectFrame') + ' · ' + item.title}
            active={sampled}
            disabled={role === 'outside' || (!sampled && full)}
            onClick={() =>
              d.changeScope(
                withSamples(
                  s,
                  sampled
                    ? s.arc!.samples.filter((id) => id !== clip.id)
                    : [...s.arc!.samples, clip.id],
                ),
              )
            }
          >
            <ScanLine />
          </Tool>
        )}
      </div>
    </article>
  )
}
export function SequenceFilm({
  map,
  d,
  seat,
  cast,
  browse,
  set,
  jump,
  examine,
}: Props) {
  const tx = useText()
  const { scope: s } = d
  const { filter, query, track } = browse
  const [pair, viewPair] = useState(
    () =>
      window.matchMedia?.('(min-width: 1040px) and (min-height: 760px)')
        ?.matches && map.items.length <= 4,
  )
  const viewing = !!(pair && map.items.length >= 2)
  const results = useMemo(
    () => filterSeats(map, filter, s, query, track ? cast : undefined),
    [map, filter, s, query, track, cast],
  )
  const pages = Math.ceil(results.length / perPage)
  const page = Math.max(0, Math.min(pages - 1, browse.page))
  const start = page * perPage
  const visible = results.slice(start, start + perPage)
  const grid = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (grid.current) {
      grid.current.scrollTop = 0
      grid.current.scrollLeft = 0
    }
  }, [page, filter, query, track])
  const scene = map.scenes[seat.scene]
  const usable = scene.clips.filter((c) => !c.issue)
  const all =
    !!usable.length && usable.every((c) => s.targets.includes(c.clip.id))
  const whole = choose(s, map, usable, all ? 'outside' : 'edit')
  const span = fillRange(s, map, seat.scene)
  return (
    <fieldset className="sq-film" disabled={d.write.isPending}>
      <section className="sq-controls">
        <div className="sq-overline">
          <div>
            <h2>{tx('sqFilm')}</h2>
            <small>
              {tx('sqScenes', {
                scenes: map.scenes.length,
                shots: map.items.length,
              })}
            </small>
          </div>
          <div>
            {map.items.length > 1 && (
              <Tool
                label={tx('sqPair')}
                active={viewing}
                onClick={() => viewPair(!viewing)}
              >
                <GalleryHorizontal />
              </Tool>
            )}
            <Tool
              label={tx('sqClear')}
              disabled={!d.selected.length}
              onClick={() =>
                d.changeScope(
                  withSamples({ ...s, targets: [], references: [] }, []),
                )
              }
            >
              <X />
            </Tool>
            <Button
              size="sm"
              variant="outline"
              disabled={!span.targets.length}
              title={tx('sqFromHint')}
              onClick={() => {
                d.changeScope(span)
                set(clear)
              }}
            >
              <Focus />
              {tx('sqFrom')}
            </Button>
          </div>
        </div>
        <Ruler map={map} seat={seat} scope={s} cast={cast} jump={jump} />
        <div className="sq-tools">
          <div className="sq-search">
            <Input
              leftIcon={<Search />}
              type="search"
              value={query}
              placeholder={tx('sqSearch')}
              aria-label={tx('sqSearch')}
              onChange={(e) => set({ query: e.target.value, page: 0 })}
            />
          </div>
          <SegmentedControl<Filter>
            size="sm"
            aria-label={tx('sqFind')}
            value={filter}
            onValueChange={(filter) => set({ filter, page: 0 })}
            options={[
              { value: 'all', label: tx('sqFilm') },
              {
                value: 'used',
                label: tx('sqChosen') + ' ' + d.selected.length,
              },
              { value: 'flagged', label: tx('sqChanges') },
            ]}
          />
        </div>
        {track && cast && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => set({ track: false, page: 0 })}
          >
            {cast.latest.name}
            <X />
          </Button>
        )}
      </section>
      <div
        className="sq-cards"
        ref={grid}
        data-pair={viewing}
        data-count={visible.length}
      >
        {viewing && (
          <SequencePair seat={seat} map={map} cast={cast} jump={jump} />
        )}
        {visible.map((item) => (
          <ShotTile
            key={item.clip.id}
            d={d}
            map={map}
            item={item}
            active={item === seat}
            examine={examine}
            cast={cast}
          />
        ))}
        {!visible.length && (
          <div className="da-empty">
            <p>{tx('sqNothing')}</p>
            <Button variant="outline" size="sm" onClick={() => set(clear)}>
              {tx('sqClearFilter')}
            </Button>
          </div>
        )}
      </div>
      <div className="sq-page">
        <span>
          {tx('sqScene', { n: seat.scene + 1 })}
          {scene.title ? ' · ' + scene.title : ''}
        </span>
        {scene.clips.length > 1 && (
          <Button
            size="sm"
            variant="ghost"
            title={tx(!whole ? 'sqLimit' : 'sqSceneTools')}
            disabled={!whole || !usable.length}
            onClick={() => whole && d.changeScope(whole)}
          >
            {tx(all ? 'sqDropScene' : 'sqPickScene')}
          </Button>
        )}
        {pages > 1 && (
          <>
            <small>
              {tx('sqPage', {
                from: start + 1,
                to: start + visible.length,
                n: results.length,
              })}
            </small>
            <Tool
              label={tx('sqPrev')}
              disabled={!page}
              onClick={() => set({ page: page - 1 })}
            >
              <ChevronLeft />
            </Tool>
            <Tool
              label={tx('sqNext')}
              disabled={page + 1 >= pages}
              onClick={() => set({ page: page + 1 })}
            >
              <ChevronRight />
            </Tool>
          </>
        )}
      </div>
    </fieldset>
  )
}
export function pageOf(index: number) {
  return Math.floor(index / perPage)
}
