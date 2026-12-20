import { useRef, useState, type PointerEvent, type KeyboardEvent } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Repeat2,
  AudioLines,
} from 'lucide-react'
import type { Cue } from '@/api/creative-script'
import { useSession, useDesk, useTimeline } from './session'
import { Tool, useText } from './common'
import { cueAt, RATE, TICK } from './dialogue-clock'
import { Waveform } from './media'
import { changeLine, resizeCue } from './scene-edits'
import { ordinal } from './scene-index'
import { clamp, type Segment, timecode } from './timeline'
import type { DeskStore } from './desk'

export const secs = (n: number) => Number((n / RATE).toFixed(3))
type Edge = 'start' | 'end' | 'move'
export function useSelectedLine(item: Segment) {
  return useDesk((s) => {
    const lines = item.clip.script?.lines
    const focused = lines?.find((l) => l.id === s.sceneLine)
    const visible = cueAt(item.clip, s.frame - item.start)
    return (s.playing ? visible : focused) ?? visible ?? focused ?? lines?.[0]
  })
}
export function jumpTo(store: DeskStore, item: Segment, line: Cue) {
  store.setState({
    playing: false,
    frame: item.start + Math.floor(line.start / TICK),
    focus: item.clip.id,
    sceneLine: line.id,
    loop: null,
    group: null,
  })
}
export function LoopLine({ item, cue }: { item: Segment; cue: Cue }) {
  const { store } = useSession(),
    tx = useText()
  const start = item.start + Math.floor(cue.start / TICK),
    end = item.start + Math.ceil(cue.end / TICK)
  const active = useDesk((s) => s.loop?.cue === cue.id)
  return (
    <Tool
      label={tx('linePlay')}
      active={active}
      onClick={() => {
        if (active) store.setState({ loop: null, playing: false })
        else
          store.setState({
            sceneLine: cue.id,
            playing: true,
            loop: { start, end, cue: cue.id },
            frame: start,
            focus: item.clip.id,
          })
      }}
    >
      <Repeat2 />
    </Tool>
  )
}
function SoundBed({ item }: { item: Segment }) {
  const { library } = useSession()
  const tx = useText()
  const audio = useDesk((s) => s.doc.audio)
  return (
    <div className="cs-cue-bed" title={tx('lineSfx')}>
      {audio.map((sound) => {
        const a = library.get(sound.asset_id)
        const first = Math.max(sound.start, item.start),
          end = Math.min(sound.start + sound.frames, item.end)
        if (!a || first >= end || !sound.volume) return null
        return (
          <span
            key={sound.id}
            style={{
              left: (100 * (first - item.start)) / item.clip.frames + '%',
              width: (100 * (end - first)) / item.clip.frames + '%',
            }}
          >
            <Waveform
              asset={a}
              from={sound.in_frame + first - sound.start}
              frames={end - first}
            />
          </span>
        )
      })}
    </div>
  )
}
function Slice({
  cue,
  item,
  selected,
}: {
  cue: Cue
  item: Segment
  selected: boolean
}) {
  const tx = useText(),
    { store, library } = useSession()
  const start = useRef<{
    edge: Edge
    x: number
    span: number
    before: Cue
    origin: number
  } | null>(null)
  const [draft, set] = useState<Cue | null>(null)
  const amount = item.clip.frames * TICK
  const line = draft ?? cue
  function save(change: Cue) {
    if (change.start === cue.start && change.end === cue.end) return
    store.getState().edit((doc) => ({
      document: changeLine(doc, item.clip.id, change),
      frame: item.start + Math.floor(change.start / TICK),
      focus: item.clip.id,
    }))
    store.setState({ sceneLine: cue.id })
  }
  function begin(e: PointerEvent<HTMLButtonElement>, edge: Edge) {
    if (!e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    jumpTo(store, item, cue)
    const width = e.currentTarget
      .closest('.cs-cue-lane')
      ?.getBoundingClientRect().width
    if (width)
      start.current = {
        edge,
        x: e.clientX,
        span: amount / width,
        before: cue,
        origin: edge === 'end' ? cue.end : cue.start,
      }
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const from = start.current
    if (!from || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const shift = (e.clientX - from.x) * from.span
    if (Math.abs(e.clientX - from.x) < 2) return set(null)
    set(resizeCue(item.clip, from.before, from.edge, from.origin + shift))
  }
  function release(commit: boolean) {
    if (commit && draft) save(draft)
    set(null)
    start.current = null
  }
  function key(e: KeyboardEvent<HTMLButtonElement>, edge: Edge) {
    const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!dir) return
    e.stopPropagation()
    e.preventDefault()
    const by = e.altKey ? 1 : e.shiftKey ? TICK * 6 : TICK
    save(
      resizeCue(
        item.clip,
        cue,
        edge,
        (edge === 'end' ? cue.end : cue.start) + dir * by,
      ),
    )
  }
  const handle = {
    disabled: item.clip.locked,
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) =>
      begin(e, e.currentTarget.dataset.edge as Edge),
    onPointerMove: move,
    onPointerUp: () => release(true),
    onPointerCancel: () => release(false),
    onLostPointerCapture: () => release(false),
    onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) =>
      key(e, e.currentTarget.dataset.edge as Edge),
  }
  const voice = line.voice,
    asset = voice && library.get(voice.asset_id)
  return (
    <div
      className="cs-cue-slice"
      data-chosen={selected}
      style={{
        left: (100 * line.start) / amount + '%',
        width: (100 * (line.end - line.start)) / amount + '%',
      }}
    >
      {asset && voice && (
        <span
          style={{
            width: (100 * voice.samples) / (line.end - line.start) + '%',
          }}
        >
          <Waveform
            asset={asset}
            from={voice.in_sample / TICK}
            frames={voice.samples / TICK}
          />
        </span>
      )}
      <button
        type="button"
        className="cs-cue-drag"
        {...handle}
        data-edge="move"
        title={line.text}
        aria-label={tx('lineMove') + ' · ' + line.text}
        onClick={(e) => {
          if (!e.detail) jumpTo(store, item, cue)
        }}
      >
        {line.text}
      </button>
      {selected && !item.clip.locked && (
        <>
          <button
            type="button"
            className="cs-cue-edge"
            {...handle}
            data-edge="start"
            aria-label={tx('lineIn')}
            title={tx('lineIn')}
          >
            <GripVertical />
          </button>
          <button
            type="button"
            className="cs-cue-edge"
            {...handle}
            data-edge="end"
            aria-label={tx('lineOut')}
            title={tx('lineOut')}
          >
            <GripVertical />
          </button>
        </>
      )}
      {draft && (
        <output>
          {secs(line.start)} – {secs(line.end)}
        </output>
      )}
    </div>
  )
}

export function CueStrip({ item }: { item: Segment }) {
  const { store } = useSession(),
    tx = useText()
  const t = useTimeline()
  const frame = useDesk((s) =>
    clamp(s.frame - item.start, 0, item.clip.frames - 1),
  )
  const cue = useSelectedLine(item)
  const jump = (dir: number) => {
    const other = t.video[item.index + dir]
    if (other) store.getState().move(other.start, other.clip.id)
  }
  const lines = item.clip.script?.lines ?? []
  return (
    <section className="cs-cue-strip" aria-label={tx('lineTrack')}>
      <div className="cs-line">
        <Tool
          label={tx('linePrev')}
          onClick={() => jump(-1)}
          disabled={!item.index}
        >
          <ChevronLeft />
        </Tool>
        <strong>{tx('lineThis', { n: ordinal(item.index) })}</strong>
        <Tool
          label={tx('lineNext')}
          onClick={() => jump(1)}
          disabled={item.index >= t.video.length - 1}
        >
          <ChevronRight />
        </Tool>
        <code>
          {timecode(frame).slice(3)} / {timecode(item.clip.frames).slice(3)}
        </code>
        {cue && <LoopLine item={item} cue={cue} />}
      </div>
      <div className="cs-cue-grid">
        <SoundBed item={item} />
        <div className="cs-cue-lane">
          {lines.map((c) => (
            <Slice key={c.id} item={item} cue={c} selected={cue?.id === c.id} />
          ))}
          {!lines.length && (
            <span>
              <AudioLines />
              {tx('lineSpeech')}
            </span>
          )}
        </div>
        <i style={{ left: (100 * frame) / item.clip.frames + '%' }} />
        {/* eslint-disable-next-line no-restricted-syntax -- Native scrub input over a two-track waveform; the standard Slider cannot overlay a custom track. */}
        <input
          type="range"
          aria-label={tx('lineTimehead')}
          min={0}
          max={item.clip.frames - 1}
          value={frame}
          aria-valuetext={timecode(frame)}
          onChange={(e) =>
            store
              .getState()
              .move(item.start + e.currentTarget.valueAsNumber, item.clip.id)
          }
        />
      </div>
    </section>
  )
}
