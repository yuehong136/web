import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useState,
  type CSSProperties,
} from 'react'
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  GalleryHorizontalEnd,
  LayoutGrid,
  Maximize,
  Minimize,
  Pause,
  Play,
  Repeat2,
  ScanEye,
  VolumeX,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useText, Tool } from './common'
import { Picture } from './preview-picture'
import { useSession } from './session'
import { type Director } from './use-director'
import {
  projection,
  type Row,
  completedVariants,
  preferredVariant,
} from './director-model'
import { RolePicker, Strip, useRowName } from './director-strip'
import { aimAt } from './take-window'
import { FPS, timecode } from './timeline'

const Board = lazy(() =>
  import('./board').then((m) => ({ default: m.BoardProof })),
)
type Compare = 'before' | 'split' | 'after'
type Head = { id: string; frame: number; playing: boolean }
function useTransport(d: Director, row: Row) {
  const { patch } = d
  const [chain, sequence] = useState(true)
  const [head, set] = useState<Head>({ id: row.id, frame: 0, playing: false })
  const playing =
    head.id === row.id && head.playing && !!row.clip && !d.state.history
  const frame = head.id === row.id ? head.frame : 0
  const clips = d.selected.filter((r) => r.clip)
  const canChain = clips.length > 1 && clips.includes(row)
  if (head.id !== row.id) set({ id: row.id, frame: 0, playing: false })
  else if (head.playing && d.state.history) set({ ...head, playing: false })
  const advance = useEffectEvent(() => {
    const next = canChain && chain ? clips[clips.indexOf(row) + 1] : undefined
    if (next) {
      set({ id: next.id, frame: 0, playing: true })
      patch({ focus: next.id })
    } else if (canChain && chain)
      set({ id: row.id, frame: row.length - 1, playing: false })
    else set({ id: row.id, frame: 0, playing: true })
  })
  const start = useEffectEvent(() => frame)
  useEffect(() => {
    if (!playing) return
    let at = performance.now()
    let initial = start()
    let raf = 0
    const tick = (stamp: number) => {
      const elapsed = Math.max(0, Math.floor(((stamp - at) * FPS) / 1000))
      const f = initial + elapsed
      if (f >= row.length) {
        advance()
        at = stamp
        initial = 0
      } else set((s) => (s.frame === f ? s : { ...s, frame: f }))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    const hide = () => {
      if (document.hidden) set((s) => ({ ...s, playing: false }))
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [playing, row.id, row.length])
  function toggle() {
    if (playing) {
      set((s) => ({ ...s, playing: false }))
      return
    }
    if (
      frame === row.length - 1 &&
      chain &&
      canChain &&
      clips.at(-1)?.id === row.id
    ) {
      set({ id: clips[0].id, frame: 0, playing: true })
      patch({ focus: clips[0].id })
    } else
      set({
        id: row.id,
        frame: frame === row.length - 1 ? 0 : frame,
        playing: true,
      })
  }
  const key = useEffectEvent((e: KeyboardEvent) => {
    if (
      e.key !== ' ' ||
      e.repeat ||
      e.defaultPrevented ||
      !row.clip ||
      e.isComposing ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      d.state.history
    )
      return
    if (
      !(e.target instanceof HTMLElement) ||
      e.target.closest(
        'button,input,textarea,select,[role=radio],[role=slider],[role=combobox],dialog,[role=dialog],[contenteditable=true]',
      )
    )
      return
    e.preventDefault()
    toggle()
  })
  useEffect(() => {
    const down = (e: KeyboardEvent) => key(e)
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])
  return {
    playing,
    frame,
    chain,
    sequence,
    canChain,
    toggle,
    seek: (n: number) => set({ id: row.id, frame: n, playing: false }),
  }
}

function Inspection({
  d,
  row,
  frame,
  jpeg,
  ordinal,
  total,
}: {
  d: Director
  row: Row
  frame: number
  jpeg: string
  ordinal: number
  total: number
}) {
  const tx = useText()
  const index = d.shown.indexOf(row)
  return (
    <>
      <div className="da-screen">
        <img
          className="da-sample"
          alt={tx('daFrameRead')}
          src={'data:image/jpeg;base64,' + jpeg}
        />
      </div>
      <div className="da-transport da-inspect">
        <Tool
          label={tx('daPrev')}
          onClick={() => d.patch({ focus: d.shown[index - 1].id })}
          disabled={!index}
        >
          <ChevronLeft />
        </Tool>
        <span className="da-line">
          <ScanEye />
          {tx('daFrameRead')} · {ordinal} / {total}
        </span>
        <code>{timecode(frame).slice(3)}</code>
        <Tool
          label={tx('daNext')}
          disabled={index + 1 >= d.shown.length}
          onClick={() => d.patch({ focus: d.shown[index + 1].id })}
        >
          <ChevronRight />
        </Tool>
      </div>
    </>
  )
}

function Projection({ d, row }: { d: Director; row: Row }) {
  const tx = useText()
  const { library, caps } = useSession()
  const { mission, detail, state, patch, source } = d
  const step = mission?.steps.find((s) => s.target_id === row.id)
  const shot = detail?.shoots.find((s) => s.id === step?.shoot_id)
  const variant = shot
    ? preferredVariant(
        completedVariants(detail, shot.id),
        state.choices[shot.id]?.variant,
      )
    : undefined
  const assetKey =
    variant !== undefined ? shot?.items[variant]?.asset_id : undefined
  const result = assetKey
    ? (library.get(assetKey) ?? detail?.assets.find((a) => a.id === assetKey))
    : undefined
  const decision = d.steps.find((s) => s.target_id === row.id)
  const { keys, titles } = projection(mission, decision, row)
  const after = !!result || !!(keys.length || titles.length)
  const mode = after ? state.compare : 'before'
  const { playing, frame, toggle, seek, chain, canChain, sequence } =
    useTransport(d, row)
  const index = d.shown.indexOf(row)
  const [split, divide] = useState(50)
  const selectedTitle = state.captions[row.id] ?? 0
  const caption = titles[selectedTitle] ?? titles[0]
  const board = source!.document.board
  const [w, h] = row.clip ? row.size : caps.formats[board.format]
  function picture(changed: boolean) {
    const style: CSSProperties = {}
    if (changed && keys.length) {
      const aim = aimAt(keys, frame)
      style.transform = 'scale(' + aim.zoom / 100 + ')'
      style.transformOrigin = aim.x / 10 + '% ' + aim.y / 10 + '%'
    }
    if (row.layer) {
      if (changed && result && row.layer.kind === 'text')
        return <Picture asset={result} frame={0} />
      const layers = changed
        ? board.layers.map((l) => {
            if (l.id !== row.id) return l
            if (caption && l.kind === 'text') return { ...l, text: caption }
            if (result && l.kind === 'image')
              return { ...l, asset_id: result.id }
            return l
          })
        : board.layers
      return (
        <Suspense fallback={<output>{tx('busy')}</output>}>
          <Board board={{ ...board, layers }} zoom={1} />
        </Suspense>
      )
    }
    if (changed && result)
      return (
        <Picture
          asset={result}
          frame={frame}
          playing={playing}
          fit={row.clip?.fit}
        />
      )
    return (
      <Picture
        asset={row.asset}
        frame={frame + (row.clip?.in_frame ?? 0)}
        fit={row.clip?.fit}
        transform={style}
        playing={playing}
      />
    )
  }
  return (
    <>
      <div className="da-screen">
        <div
          className="da-crop"
          style={
            { '--da-ratio': w / h, '--da-split': split + '%' } as CSSProperties
          }
        >
          {mode !== 'after' && (
            <div className="da-surface" key="before">
              {picture(false)}
            </div>
          )}
          {mode !== 'before' && (
            <div
              className="da-surface"
              key="after"
              data-wipe={mode === 'split'}
            >
              {picture(true)}
            </div>
          )}
          {mode === 'split' && (
            <div className="da-wipe">
              <Input
                className="border-0 p-0"
                type="range"
                min={0}
                max={100}
                step={1}
                value={split}
                aria-label={tx('daSplitPos')}
                onChange={(e) => divide(e.target.valueAsNumber)}
              />
              <span>
                <ArrowLeftRight />
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="da-transport">
        <div className="da-controls">
          <Tool
            label={tx('daPrev')}
            onClick={() => patch({ focus: d.shown[index - 1].id })}
            disabled={!index}
          >
            <ChevronLeft />
          </Tool>
          {row.clip && (
            <Button
              size="icon-sm"
              aria-label={tx(playing ? 'daPause' : 'play')}
              onClick={toggle}
            >
              {playing ? <Pause /> : <Play />}
            </Button>
          )}
          <Tool
            label={tx('daNext')}
            disabled={index + 1 >= d.shown.length}
            onClick={() => patch({ focus: d.shown[index + 1].id })}
          >
            <ChevronRight />
          </Tool>
        </div>
        {row.clip && (
          <>
            <code>
              {timecode(frame).slice(3)}{' '}
              <span>/ {timecode(row.length).slice(3)}</span>
            </code>
            <Slider
              className="da-scrub"
              aria-label={tx('daFrame')}
              aria-valuetext={timecode(frame)}
              min={0}
              max={row.length - 1}
              value={[frame]}
              onValueChange={([f]) => seek(f)}
            />
            {canChain && (
              <Tool
                label={tx(chain ? 'daChain' : 'daRepeat')}
                active={chain}
                onClick={() => sequence(!chain)}
              >
                {chain ? <GalleryHorizontalEnd /> : <Repeat2 />}
              </Tool>
            )}
            <span className="da-mute" title={tx('daSilent')}>
              <VolumeX aria-label={tx('daSilent')} />
            </span>
          </>
        )}
        {after ? (
          <SegmentedControl<Compare>
            value={mode}
            size="sm"
            aria-label={tx('daSplit')}
            onValueChange={(compare) => patch({ compare })}
            options={[
              { value: 'before', label: tx('daBefore') },
              { value: 'split', label: tx('daSplit') },
              { value: 'after', label: tx(result ? 'daResult' : 'daAfter') },
            ]}
          />
        ) : (
          decision &&
          ['animate', 'relight'].includes(decision.source) && (
            <small>{tx('daPendingImage')}</small>
          )
        )}
      </div>
    </>
  )
}

export function DirectorMonitor({ d }: { d: Director }) {
  const row = d.focused
  const tx = useText()
  const name = useRowName()
  const { grid, large, review } = d.state
  const offer = review?.kind === 'plan' ? review.offer : undefined
  const slot = row && offer?.context.slots[d.selected.indexOf(row)]
  const jpeg = slot?.image && offer?.stills[slot.image - 1]
  if (!row)
    return (
      <div className="da-empty">
        <Clapperboard />
        {tx('daEmpty')}
      </div>
    )
  return (
    <div className="da-monitor">
      <div className="da-identify">
        <div className="da-title">
          <small>{name(row)}</small>
          <strong title={row.name}>{row.name || name(row)}</strong>
        </div>
        {offer && !jpeg && (
          <small className="da-no-image">{tx('daTextOnly')}</small>
        )}
        <RolePicker d={d} row={row} />
        <div className="da-actions">
          <Tool
            active={grid}
            label={tx(grid ? 'daViewer' : 'daSheet')}
            onClick={() => d.patch((s) => ({ grid: !s.grid }))}
          >
            {grid ? <GalleryHorizontalEnd /> : <LayoutGrid />}
          </Tool>
          <Tool
            label={tx(large ? 'daNormal' : 'daFocus')}
            onClick={() => d.patch({ large: !large })}
          >
            {large ? <Minimize /> : <Maximize />}
          </Tool>
        </div>
      </div>
      {grid ? (
        <Strip d={d} grid />
      ) : (
        <>
          {jpeg && offer && slot?.image && slot.sampled_frame !== undefined ? (
            <Inspection
              d={d}
              row={row}
              frame={slot.sampled_frame}
              jpeg={jpeg}
              ordinal={slot.image}
              total={offer.stills.length}
            />
          ) : (
            <Projection d={d} row={row} />
          )}
          {!large && <Strip d={d} />}
        </>
      )}
    </div>
  )
}
