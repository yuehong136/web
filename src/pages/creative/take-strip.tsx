import { useEffect, useRef, type CSSProperties } from 'react'
import { Slider as Range } from '@base-ui/react/slider'
import {
  Brackets,
  ChevronLeft,
  ChevronRight,
  Diamond,
  Frame,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Numeric } from './inspector'
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/components/ui/popover'
import { Tool, useText } from './common'
import { useSetup, useTake } from './shoot-store'
import { useMedia } from './media'
import { useSession } from './session'
import { FPS, timecode } from './timeline'
import { initialWindow, maxTrial } from './take-window'

export const edgeKeys = { start: 'I', end: 'O' } as const
export const tc = (value: number) => timecode(value).slice(3)
export const seconds = (n: number) => String(+(n / FPS).toFixed(2))

export function useRehearsal() {
  const draft = useTake()
  const playing = useSetup((s) => s.playing)
  useEffect(() => {
    if (!playing) return
    const {
      range: { start, end, frame },
    } = draft.getState()
    const started = performance.now()
    let id = 0
    const tick = (now: number) => {
      const state = draft.getState()
      if (!state.playing) return
      const next =
        start +
        ((frame -
          start +
          Math.floor((Math.max(0, now - started) * FPS) / 1000)) %
          (end - start))
      if (next !== state.range.frame) state.seek(next, true)
      id = requestAnimationFrame(tick)
    }
    const stop = () => {
      if (document.hidden) draft.setState({ playing: false })
    }
    document.addEventListener('visibilitychange', stop)
    id = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(id)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [draft, playing])
}

// A single muted decoder seeks across the existing proxy. The strip never
// dispatches a frame-extraction request for each tick of a drag.
function ContactSheet() {
  const source = useSetup((s) => s.source)
  const { url } = useMedia(useSession(), source.asset)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const host = canvas.current
    const ctx = host?.getContext('2d')
    if (!ctx || !host || !url) return
    const count = 12
    const w = host.width / count,
      h = host.height
    let index = 0
    const paint = (
      img: HTMLImageElement | HTMLVideoElement,
      a: number,
      b: number,
    ) => {
      if (!a || !b) return
      const k = Math.max(w / a, h / b),
        sw = w / k,
        sh = h / k
      ctx.drawImage(img, (a - sw) / 2, (b - sh) / 2, sw, sh, index * w, 0, w, h)
      index++
    }
    if (source.asset?.kind === 'image') {
      const img = new Image()
      img.onload = () => {
        for (let n = 0; n < count; n++)
          paint(img, img.naturalWidth, img.naturalHeight)
      }
      img.src = url
      return () => {
        img.onload = null
      }
    }
    const probe = document.createElement('video')
    probe.muted = true
    probe.preload = 'auto'
    const seek = () => {
      const at =
        Math.floor(((index + 0.5) * source.length) / count) +
        (source.clip?.in_frame ?? 0)
      probe.currentTime = (at + 0.25) / FPS
    }
    probe.onloadedmetadata = seek
    probe.onseeked = () => {
      if (probe.readyState < 2 || index >= count) return
      paint(probe, probe.videoWidth, probe.videoHeight)
      if (index < count) seek()
    }
    probe.src = url
    return () => {
      probe.onloadedmetadata = probe.onseeked = null
      probe.removeAttribute('src')
      probe.load()
    }
  }, [source, url])
  return <canvas ref={canvas} width={1728} height={96} />
}

type StripKeys = {
  markers?: { at: number }[]
  onMarker?: (index: number) => void
}
function Trim({ markers, onMarker }: StripKeys) {
  const tx = useText(),
    draft = useTake()
  const { start, end, frame } = useSetup((s) => s.range)
  const length = useSetup((s) => s.source.length)
  const manual = useSetup((s) => (s.operation === 'camera' ? s.keys : null))
  const keys = markers ?? manual
  const edge = draft.getState().edge
  const seek = draft.getState().seek
  const portion = (n: number) => (100 * n) / length + '%'
  return (
    <div
      className="cs-take-band"
      style={
        { '--start': portion(start), '--end': portion(end) } as CSSProperties
      }
    >
      <div aria-hidden="true" className="cs-band-art">
        <ContactSheet />
      </div>
      <Range.Root<number>
        min={0}
        max={Math.max(1, length - 1)}
        disabled={length < 2}
        value={frame}
        className="cs-take-scrubber"
        thumbAlignment="center"
        onValueChange={(n) => seek(n)}
      >
        <Range.Control className="cs-take-track" title={tx('takeScrub')}>
          <Range.Track
            className="cs-take-track"
            style={{ marginInline: portion(0.5) }}
          >
            <Range.Thumb
              className="cs-take-head"
              aria-label={tx('takeCursor')}
              aria-valuetext={tc(frame)}
            />
          </Range.Track>
        </Range.Control>
      </Range.Root>
      <Range.Root<number[]>
        min={0}
        max={length}
        value={[start, end]}
        thumbAlignment="center"
        thumbCollisionBehavior="none"
        minStepsBetweenValues={1}
        className="cs-take-trim"
        aria-label={tx('takeLimits')}
        onValueChange={([a, b]) => {
          if (a !== start) edge('start', a)
          else if (b !== end) edge('end', b)
        }}
      >
        <Range.Control className="cs-take-track">
          <Range.Track className="cs-take-track">
            <Range.Indicator className="cs-take-selection" />
            <Range.Thumb
              index={0}
              className="cs-take-grip"
              data-edge="start"
              aria-label={tx('takeInLabel')}
              aria-valuetext={tc(start)}
            />
            <Range.Thumb
              index={1}
              className="cs-take-grip"
              data-edge="end"
              aria-label={tx('takeOutLabel')}
              aria-valuetext={tc(end - 1)}
            />
          </Range.Track>
        </Range.Control>
      </Range.Root>
      {keys?.map((k, index) => (
        <button
          key={k.at}
          type="button"
          className="cs-time-key"
          style={{ left: portion(k.at + 0.5) }}
          aria-label={tx('takeKeyAt', { time: tc(k.at) })}
          aria-pressed={k.at === frame}
          onClick={() => {
            onMarker?.(index)
            seek(k.at)
          }}
        >
          <Diamond />
        </button>
      ))}
    </div>
  )
}

function Precise() {
  const tx = useText()
  const store = useTake()
  const { start, frame, end } = useSetup((s) => s.range)
  const length = useSetup((s) => s.source.length)
  const controls = [
    [
      'takeInLabel',
      start,
      0,
      end - 1,
      (n: number) => store.getState().edge('start', n),
    ],
    [
      'takeCursor',
      frame,
      start,
      end - 1,
      (n: number) => store.getState().seek(n),
    ],
    [
      'takeOutLabel',
      end - 1,
      start,
      length - 1,
      (n: number) => store.getState().edge('end', n + 1),
    ],
  ] as const
  return (
    <Popover
      onOpenChange={(v) => {
        if (v) store.setState({ playing: false })
      }}
    >
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          className="cs-tc-button"
          aria-label={tx('takeTime')}
        >
          <Brackets />
          <code>{tc(frame)}</code>
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" className="w-72">
        <div className="grid grid-cols-3 gap-2">
          {controls.map(([label, current, min, max, change]) => (
            <Numeric
              key={label}
              label={tx(label)}
              value={current}
              min={min}
              max={max}
              change={change}
            />
          ))}
        </div>
        <p className="mt-2 text-xs text-fg-muted">{tx('takeTimeHelp')}</p>
      </PopoverContent>
    </Popover>
  )
}

export function TakeStrip({
  grab,
  busy,
  markers,
  onMarker,
}: StripKeys & {
  grab?: () => void
  busy: boolean
}) {
  const tx = useText(),
    draft = useTake()
  const { frame, start, end } = useSetup((s) => s.range)
  const { seek, edge, setRange, source } = draft.getState()
  const playing = useSetup((s) => s.playing)
  const n = end - start
  return (
    <fieldset className="cs-take-strip" aria-label={tx('takeLimits')}>
      <div className="cs-take-bar">
        <div className="cs-row">
          <Tool
            label={tx('prevFrame')}
            disabled={frame === start}
            onClick={() => seek(frame - 1)}
          >
            <ChevronLeft />
          </Tool>
          <Tool
            label={tx(playing ? 'playing' : 'takeLoop')}
            shortcut="Space"
            disabled={n < 2}
            onClick={() => draft.setState({ playing: !playing })}
          >
            {playing ? <Pause /> : <Play />}
          </Tool>
          <Tool
            label={tx('nextFrame')}
            disabled={frame === end - 1}
            onClick={() => seek(frame + 1)}
          >
            <ChevronRight />
          </Tool>
          <Precise />
        </div>
        <div className="cs-row cs-mark-in">
          <Tool
            label={tx('takeIn')}
            shortcut={edgeKeys.start}
            onClick={() => edge('start', frame)}
          >
            {edgeKeys.start}
          </Tool>
          <Tool
            label={tx('takeOut')}
            shortcut={edgeKeys.end}
            onClick={() => edge('end', frame + 1)}
          >
            {edgeKeys.end}
          </Tool>
          <Tool
            label={tx('takeReset')}
            onClick={() => setRange(initialWindow(source.length, frame))}
          >
            <RotateCcw />
          </Tool>
        </div>
        {grab && (
          <Button
            variant="outline"
            size="sm"
            aria-label={tx('takeFrame')}
            disabled={busy || source.locked}
            onClick={grab}
          >
            <Frame />
            <span>{tx('takeFrame')}</span>
          </Button>
        )}
      </div>
      <Trim markers={markers} onMarker={onMarker} />
      <div className="cs-take-times">
        <code>{tc(start)}</code>
        <span>
          {n === source.length &&
            source.length <= maxTrial &&
            tx('takeAll') + ' · '}
          {tx('takeLength', { n, s: seconds(n) })}
        </span>
        <code>{tc(end - 1)}</code>
      </div>
    </fieldset>
  )
}
