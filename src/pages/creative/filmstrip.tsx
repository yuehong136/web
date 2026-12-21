import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  Clapperboard,
  Copy,
  Lock,
  Minus,
  Plus,
  Scissors,
  Trash2,
  Unlock,
  ZoomOut,
} from 'lucide-react'
import type { Sound } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import { ASSET_DRAG, CLIP_DRAG, useActions } from './actions'
import { Tool, useText } from './common'
import { liveDocument } from './desk'
import { Poster, Waveform } from './media'
import { useDesk, useSession, useTimeline } from './session'
import {
  clamp,
  FPS,
  indexCut,
  reorder,
  timecode,
  trim,
  type Segment,
  type Timeline,
} from './timeline'
import { SequenceOverview } from './sequence-overview'
import './filmstrip.css'

const gutter = 68
const position = (start: number, frames: number, scale: number) => ({
  left: start * scale,
  width: Math.max(2, frames * scale - 1),
})
type Edge = 'in' | 'out' | 'move'
function Handles({
  onDrag,
}: {
  onDrag: (edge: Edge, event: ReactPointerEvent) => void
}) {
  return (
    <>
      <span className="cs-handle" onPointerDown={(e) => onDrag('in', e)} />
      <span
        className="cs-handle cs-end"
        onPointerDown={(e) => onDrag('out', e)}
      />
    </>
  )
}
export function useReorder() {
  const { store, library } = useSession()
  return (id: string, target: number) => {
    store.getState().edit((doc) => {
      const index = doc.clips.findIndex((c) => c.id === id)
      const clips = reorder(doc.clips, index, target)
      if (clips === doc.clips) return { document: doc }
      const next = { ...doc, clips }
      return {
        document: next,
        focus: id,
        frame: indexCut(next, library).positions.get(id)?.start,
      }
    })
  }
}

function Controls({
  zoom,
  setZoom,
}: {
  zoom: number
  setZoom: (z: number) => void
}) {
  const { store, sharedBranch } = useSession()
  const doc = useDesk(liveDocument)
  const focus = useDesk((s) => s.focus)
  const trial = useDesk((s) => !!s.trial)
  const selected =
    doc.clips.find((c) => c.id === focus) ??
    doc.audio.find((a) => a.id === focus)
  const tx = useText()
  const actions = useActions()
  const disabled = !selected || trial || selected.locked
  return (
    <div className="cs-strip-actions">
      <div className="cs-tools">
        <Tool
          label={tx('split')}
          disabled={disabled}
          shortcut="S"
          onClick={actions.cut}
        >
          <Scissors />
        </Tool>
        <Tool
          label={tx('duplicate')}
          disabled={disabled}
          onClick={() => selected && actions.duplicate(selected)}
        >
          <Copy />
        </Tool>
        <Tool
          label={tx(selected?.locked ? 'unlock' : 'lock')}
          disabled={!selected || trial || !!sharedBranch}
          onClick={() => actions.lock(focus)}
        >
          {selected?.locked ? <Lock /> : <Unlock />}
        </Tool>
        <Tool
          label={tx('remove')}
          disabled={disabled}
          shortcut="⌫"
          onClick={() => actions.remove()}
        >
          <Trash2 />
        </Tool>
      </div>
      <div className="cs-tools">
        <Button
          variant="ghost"
          size="sm"
          disabled={trial}
          onClick={() => store.getState().setView('story')}
        >
          <Clapperboard />
          {tx('shots', { n: doc.clips.length })}
        </Button>
        <Tool label={tx('fit')} onClick={() => setZoom(1)}>
          <ZoomOut />
        </Tool>
        <Tool
          label={tx('zoomOut')}
          disabled={zoom === 1}
          onClick={() => setZoom(Math.max(1, zoom / 2))}
        >
          <Minus />
        </Tool>
        <Tool
          label={tx('zoomIn')}
          disabled={zoom >= 512}
          onClick={() => setZoom(zoom * 2)}
        >
          <Plus />
        </Tool>
      </div>
    </div>
  )
}

function Ruler({
  start,
  end,
  scale,
  clock,
}: {
  start: number
  end: number
  scale: number
  clock: Timeline
}) {
  const interval =
    [
      1, 4, 8, 12, 24, 48, 120, 240, 480, 720, 1440, 2880, 7200, 14400, 28800,
    ].find((n) => n * scale >= 70) ?? 43200
  const ticks = []
  for (
    let f = Math.max(0, Math.floor(start / interval) * interval);
    f <= Math.min(clock.length, end);
    f += interval
  ) {
    ticks.push(
      <span key={f} style={{ left: f * scale }}>
        {timecode(f).slice(3, interval < FPS ? undefined : 8)}
      </span>,
    )
  }
  return (
    <div
      className="cs-ruler"
      aria-hidden="true"
      style={{ backgroundSize: (interval * scale) / 4 + 'px 100%' }}
    >
      {ticks}
    </div>
  )
}

function Playhead({
  scale,
  scroll,
}: {
  scale: number
  scroll: HTMLDivElement | null
}) {
  const frame = useDesk((s) => s.frame)
  const playing = useDesk((s) => s.playing)
  const x = scale * frame
  useEffect(() => {
    if (!scroll || !playing) return
    const left = scroll.scrollLeft,
      right = left + scroll.clientWidth - gutter
    if (x < left || x > right - 8)
      scroll.scrollTo({ left: Math.max(0, x - 24) })
  }, [playing, x, scroll])
  return (
    <div
      className="cs-playhead"
      style={{ transform: 'translateX(' + x + 'px)' }}
    />
  )
}

export function Filmstrip() {
  const [scroll, bind] = useState<HTMLDivElement | null>(null)
  const [viewport, measure] = useState({ width: 720, left: 0 })
  const [zoom, setZoom] = useState(1)
  const [offset, track] = useState<{
    id: string
    edge: Edge
    delta: number
  } | null>(null)
  const [drop, highlight] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const tx = useText()
  const space = useSession()
  const { store, library } = space
  const clock = useTimeline()
  const doc = useDesk(liveDocument)
  const focus = useDesk((s) => s.focus)
  const trial = useDesk((s) => !!s.trial)
  const actions = useActions()
  const reorderClip = useReorder()
  const { width, left } = viewport
  const scale = Math.min(
    32,
    (Math.max(1, width - 18) * zoom) / Math.max(clock.length, FPS * 4),
  )
  const start = Math.max(0, (left - 70) / scale),
    end = (left + width + 70) / scale
  const clips = useMemo(
    () => clock.video.filter((c) => c.end >= start && c.start <= end),
    [clock, start, end],
  )
  const dense = clips.length > 120
  useEffect(() => {
    if (!scroll) return
    const update = () =>
      measure({ width: scroll.clientWidth - gutter, left: scroll.scrollLeft })
    const observer = new ResizeObserver(update)
    observer.observe(scroll)
    scroll.addEventListener('scroll', update)
    return () => {
      observer.disconnect()
      scroll.removeEventListener('scroll', update)
    }
  }, [scroll])
  useEffect(() => {
    if (!scroll) return
    const item =
      clock.positions.get(focus) ?? doc.audio.find((a) => a.id === focus)
    if (!item) return
    const x = item.start * scale
    if (
      x < scroll.scrollLeft ||
      x > scroll.scrollLeft + scroll.clientWidth - gutter - 8
    )
      scroll.scrollTo({ left: Math.max(0, x - 32) })
  }, [scroll, scale, focus, clock, doc.audio])

  function at(x: number) {
    return clamp(
      Math.round(
        (x - (ref.current?.getBoundingClientRect().left ?? 0)) / scale,
      ),
      0,
      clock.length,
    )
  }
  function scrub(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const jump = (px: number) => {
      const frame = clamp(at(px), 0, clock.length - 1)
      store.getState().move(frame, clock.at(frame)?.clip.id ?? '')
    }
    jump(e.clientX)
    el.onpointermove = (event) => jump(event.clientX)
    el.onlostpointercapture = () => {
      el.onpointermove = null
      el.onlostpointercapture = null
    }
  }
  function handle(item: Segment | Sound, edge: Edge, e: ReactPointerEvent) {
    e.stopPropagation()
    if (e.button !== 0 || trial || ('clip' in item ? item.clip : item).locked)
      return
    const node = e.currentTarget as HTMLElement
    const id = 'clip' in item ? item.clip.id : item.id
    store.getState().move(item.start, id)
    const origin = e.clientX
    node.setPointerCapture(e.pointerId)
    const delta = (event: PointerEvent) =>
      Math.round((event.clientX - origin) / scale)
    node.onpointermove = (event) => track({ id, edge, delta: delta(event) })
    node.onpointerup = (event) => {
      const amount = delta(event)
      if (amount)
        store
          .getState()
          .edit((current) =>
            current !== doc
              ? { document: current }
              : { document: trim(doc, item, edge, amount, library), focus: id },
          )
    }
    node.onlostpointercapture = () => {
      node.onpointermove = node.onpointerup = node.onlostpointercapture = null
      track(null)
    }
  }
  const ghost = (id: string) =>
    offset?.id === id
      ? {
          transform:
            offset.edge === 'move'
              ? 'translateX(' + offset.delta * scale + 'px)'
              : undefined,
        }
      : undefined
  function deltaLabel(id: string) {
    return offset?.id === id ? (
      <code className="cs-delta">{tx('frames', { n: offset.delta })}</code>
    ) : null
  }
  return (
    <section className="cs-strip" aria-label={tx('cut')}>
      <Controls zoom={zoom} setZoom={setZoom} />
      <div className="cs-scroll" ref={bind}>
        <div className="cs-track-names">
          <code>V1</code>
          <code>A1</code>
          <code>A2</code>
        </div>
        <div
          className="cs-tracks"
          ref={ref}
          style={{ width: Math.max(width, clock.length * scale + 17) }}
          onPointerDown={scrub}
        >
          <Ruler start={start} end={end} scale={scale} clock={clock} />
          <div
            className="cs-lane cs-pictures"
            onDragOver={(e) => {
              if (!trial && e.dataTransfer.types.includes(ASSET_DRAG))
                e.preventDefault()
            }}
            onDrop={(e) => {
              if (trial) return
              const asset = library.get(e.dataTransfer.getData(ASSET_DRAG))
              if (asset) {
                e.preventDefault()
                const shot = dense ? clock.at(at(e.clientX)) : undefined
                if (shot) actions.audition(asset, shot.clip.id)
                else actions.append(asset)
              }
            }}
          >
            {dense ? (
              <SequenceOverview
                items={clips}
                scale={scale}
                zoomTo={() => {
                  const chosen =
                    clock.positions.get(focus) ??
                    clock.at(store.getState().frame) ??
                    clips[0]
                  setZoom(
                    Math.min(
                      512,
                      Math.max(
                        zoom * 2,
                        Math.ceil((zoom * 88) / (chosen.clip.frames * scale)),
                      ),
                    ),
                  )
                  store.getState().move(chosen.start, chosen.clip.id)
                }}
              />
            ) : (
              clips.map((item) => {
                const { clip, asset, shot } = item
                return (
                  <div
                    className="cs-strip-item"
                    key={clip.id}
                    style={position(item.start, clip.frames, scale)}
                    data-current={focus === clip.id}
                    data-drop={drop === clip.id}
                    onPointerDown={(e) => e.stopPropagation()}
                    onDragOver={(e) => {
                      if (
                        !trial &&
                        (e.dataTransfer.types.includes(CLIP_DRAG) ||
                          e.dataTransfer.types.includes(ASSET_DRAG))
                      ) {
                        e.preventDefault()
                        highlight(clip.id)
                      }
                    }}
                    onDragLeave={() => highlight('')}
                    onDrop={(e) => {
                      if (trial) return
                      e.preventDefault()
                      e.stopPropagation()
                      highlight('')
                      const asset = library.get(
                        e.dataTransfer.getData(ASSET_DRAG),
                      )
                      const id = e.dataTransfer.getData(CLIP_DRAG)
                      if (id) reorderClip(id, item.index)
                      else if (asset) actions.audition(asset, clip.id)
                    }}
                  >
                    <button
                      type="button"
                      className="cs-shot-strip"
                      draggable={!trial && !clip.locked}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(CLIP_DRAG, clip.id)
                        e.dataTransfer.effectAllowed = 'move'
                      }}
                      onDragEnd={() => highlight('')}
                      onClick={() => store.getState().move(item.start, clip.id)}
                      onDoubleClick={() =>
                        store.getState().inspect('properties', true)
                      }
                      title={shot.title}
                      aria-label={shot.title}
                    >
                      {asset && clip.frames * scale >= 18 && (
                        <Poster space={space} asset={asset} />
                      )}
                      <span>
                        {clip.locked && <Lock />}
                        {String(item.index + 1).padStart(2, '0')} · {shot.title}
                      </span>
                    </button>
                    {!trial && !clip.locked && focus === clip.id && (
                      <Handles onDrag={(edge, e) => handle(item, edge, e)} />
                    )}
                    {deltaLabel(clip.id)}
                  </div>
                )
              })
            )}
          </div>
          {(['a1', 'a2'] as const).map((lane) => (
            <div
              key={lane}
              className="cs-lane cs-sounds"
              aria-label={tx(lane)}
              onDragOver={(e) => {
                if (!trial && e.dataTransfer.types.includes(ASSET_DRAG))
                  e.preventDefault()
              }}
              onDrop={(e) => {
                if (trial) return
                const asset = library.get(e.dataTransfer.getData(ASSET_DRAG))
                if (asset) {
                  e.preventDefault()
                  actions.append(asset, lane, at(e.clientX))
                }
              }}
            >
              {doc.audio
                .filter(
                  (a) =>
                    a.track === lane &&
                    a.start <= end &&
                    a.start + a.frames >= start,
                )
                .map((item) => {
                  const asset = library.get(item.asset_id)
                  return (
                    <div
                      key={item.id}
                      className="cs-strip-item"
                      data-current={focus === item.id}
                      style={{
                        ...position(item.start, item.frames, scale),
                        ...ghost(item.id),
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="cs-audio-strip"
                        aria-label={asset?.name}
                        title={asset?.name}
                        onPointerDown={(e) => handle(item, 'move', e)}
                        onClick={(e) => {
                          if (!e.detail || item.locked)
                            store.getState().move(item.start, item.id)
                        }}
                        onDoubleClick={() =>
                          store.getState().inspect('properties', true)
                        }
                      >
                        {asset && (
                          <Waveform
                            asset={asset}
                            from={item.in_frame}
                            frames={item.frames}
                          />
                        )}
                        <span>
                          {item.locked && <Lock />}
                          {asset?.name}
                        </span>
                      </button>
                      {!trial && !item.locked && focus === item.id && (
                        <Handles onDrag={(edge, e) => handle(item, edge, e)} />
                      )}
                      {deltaLabel(item.id)}
                    </div>
                  )
                })}
            </div>
          ))}
          <Playhead scroll={scroll} scale={scale} />
        </div>
      </div>
    </section>
  )
}
