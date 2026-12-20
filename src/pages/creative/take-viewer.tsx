import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useState,
  type CSSProperties,
} from 'react'
import { Pause, Play, Repeat2 } from 'lucide-react'
import type { Asset } from '@/api/creative-document'
import type { Shoot } from '@/api/creative-shoots'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Tool, useText } from './common'
import { activeRegion, letter } from './direction'
import { useTake, useSetup } from './shoot-store'
import { useSession } from './session'
import { Missing, useMedia } from './media'
import { SyncedVideo } from './transport'
import { FPS } from './timeline'
import { aimAt } from './take-window'
import { FrameReview } from './frame-review'
import { Cross } from './take-camera'
import { InkTools, InkOverlay } from './take-ink'
import { TakeStrip, tc } from './take-strip'
import { TakeChoice } from './take-results'

const Proof = lazy(() =>
  import('./board').then((m) => ({ default: m.BoardProof })),
)
function Picture({
  asset,
  frame,
  fit = 'contain',
  playing = false,
  transform,
}: {
  asset?: Asset
  frame: number
  fit?: 'cover' | 'contain'
  playing?: boolean
  transform?: CSSProperties
}) {
  const session = useSession(),
    tx = useText()
  const { url, isError } = useMedia(session, asset)
  if (!asset || isError) return <Missing />
  if (!url) return <output>{tx('busy')}</output>
  return (
    <div className="cs-take-base" style={transform}>
      {asset.kind === 'video' ? (
        <SyncedVideo
          key={asset.id}
          frame={frame}
          url={url}
          fit={fit}
          playing={playing}
        />
      ) : (
        <img
          draggable={false}
          style={{ objectFit: fit }}
          src={url}
          alt={asset.name}
        />
      )}
    </div>
  )
}
function CanvasProof({ preview = false }: { preview?: boolean }) {
  const { data } = useSession()
  const { board } = data.revision.document
  const source = useSetup((s) => s.source)
  const text = useSetup((s) => s.text)
  const row = useSetup((s) => s.samples[s.sample])
  const layers = preview
    ? board.layers.map((l) => {
        if (l.id === source.id && l.kind === 'image' && row.picture_id)
          return { ...l, asset_id: row.picture_id }
        if (l.id === text && row.caption) return { ...l, text: row.caption }
        return l
      })
    : board.layers
  return (
    <Suspense>
      <Proof board={preview ? { ...board, layers } : board} zoom={1} />
    </Suspense>
  )
}

export function TakeViewer({
  grab,
  busy,
}: {
  grab: () => void
  busy: boolean
}) {
  const s = useSetup((v) => v),
    tx = useText(),
    { caps, data } = useSession()
  const {
    source,
    range: { frame },
    operation,
    playing,
  } = s
  const region = activeRegion(s)
  const layout = operation === 'layout'
  const camera = operation === 'camera'
  const { x, y, zoom } = aimAt(s.keys, frame)
  const [w, h] = layout
    ? caps.formats[data.revision.document.board.format]
    : source.size
  const style = camera
    ? {
        transform: 'scale(' + zoom / 100 + ')',
        transformOrigin: x / 10 + '% ' + y / 10 + '%',
      }
    : undefined
  return (
    <>
      <div className="cs-direct-stage">
        <div className="cs-direct-meta">
          <span>
            {tx(
              layout
                ? 'board'
                : source.layer
                  ? 'takePlate'
                  : camera
                    ? 'takeMove'
                    : 'takeVideoFrame',
            )}
          </span>
          <code>
            {camera && Math.round(zoom) + '% · '}
            {w} × {h}
          </code>
        </div>
        <div className="cs-screen">
          <div
            className="cs-picture cs-working-picture"
            style={{ '--frame-ratio': w / h } as CSSProperties}
          >
            {layout ? (
              <CanvasProof preview />
            ) : (
              <>
                <Picture
                  asset={source.asset}
                  frame={frame + (source.clip?.in_frame ?? 0)}
                  fit={source.clip?.fit}
                  playing={playing}
                  transform={style}
                />
                {camera && <Cross />}
                {region && <InkOverlay />}
              </>
            )}
          </div>
        </div>
        {region && <InkTools />}
        {region && <small className="cs-mark-hint">{tx('takeInkHint')}</small>}
      </div>
      {source.clip && <TakeStrip grab={grab} busy={busy} />}
    </>
  )
}

function useLoop(length: number, start: number) {
  const [frame, seek] = useState(start)
  const [playing, play] = useState(false)
  const atStart = useEffectEvent(() => frame)
  useEffect(() => {
    if (!playing || length < 2) return
    let id = 0
    const initial = performance.now()
    const origin = atStart()
    const tick = (t: number) => {
      const progress = Math.floor((Math.max(0, t - initial) * FPS) / 1000)
      seek((origin + progress) % length)
      id = requestAnimationFrame(tick)
    }
    const pause = () => {
      if (document.hidden) play(false)
    }
    document.addEventListener('visibilitychange', pause)
    id = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(id)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [playing, length])
  return {
    frame,
    playing,
    toggle: () => play(!playing),
    scrub: (n: number) => {
      play(false)
      seek(n)
    },
  }
}

function ReviewImages({
  r,
  index,
  raw,
  other,
}: {
  r: Shoot
  index: number
  raw: boolean
  other: number
}) {
  const tx = useText()
  const { library, caps, data } = useSession()
  const {
    scope: { direction: d, action, track, source_id },
  } = r
  const result = r.items[index]
  const before = library.get(source_id ?? '')
  const asset = library.get((raw ? result.raw_id : result.asset_id) ?? '')
  const otherAsset = library.get(r.items[other]?.asset_id ?? '')
  const clip = data.revision.document.clips.find((c) => c.id === d.target_id)
  const current = d.revision_id === data.revision.id
  const video =
    track === 'v1' &&
    !raw &&
    action !== 'frame' &&
    (asset?.kind === 'video' || before?.kind === 'video')
  const length = video
    ? d.end - d.start
    : raw && asset?.kind === 'video'
      ? asset.properties.frames
      : 1
  const { frame, playing, toggle, scrub } = useLoop(
    length,
    video ? d.frame - d.start : 0,
  )
  const [w, h] =
    track === 'v1' && current && !raw
      ? caps.formats[data.revision.document.format]
      : [asset?.properties.width ?? 1, asset?.properties.height ?? 1]
  const title = tx('takeSample', { letter: letter(index) })
  return (
    <>
      <FrameReview
        ratio={w / h}
        previousRatio={w / h}
        beforeLabel={
          otherAsset
            ? tx('takeSample', { letter: letter(other) })
            : tx('takeBefore')
        }
        afterLabel={raw ? tx('takeRaw') : title}
        before={
          raw ? undefined : otherAsset ? (
            <Picture asset={otherAsset} frame={frame} playing={playing} />
          ) : !current ? undefined : action === 'layout' ? (
            <CanvasProof />
          ) : (
            <Picture
              asset={before}
              frame={(clip?.in_frame ?? 0) + d.start + frame}
              playing={playing}
              fit={clip?.fit}
            />
          )
        }
        after={<Picture asset={asset} frame={frame} playing={playing} />}
      />
      {length > 1 && (
        <div className="cs-take-slider cs-compare-time">
          <Tool label={tx(playing ? 'playing' : 'takeLoop')} onClick={toggle}>
            {playing ? <Pause /> : <Play />}
          </Tool>
          <Slider
            aria-label={tx('takePlayhead')}
            value={[frame]}
            min={0}
            max={length - 1}
            onValueChange={(v) => scrub(v[0])}
          />
          <code>{tc(frame)}</code>
        </div>
      )}
    </>
  )
}

export function TakeReview({ r, index }: { r: Shoot; index: number }) {
  const tx = useText(),
    draft = useTake()
  const [raw, original] = useState(false)
  const [other, compare] = useState(-1)
  const choices = r.items.flatMap((it, i) => (it.asset_id ? [i] : []))
  const compareWith = other === index ? -1 : other
  const hasRaw = !!r.items[index].raw_id
  return (
    <>
      <div className="cs-direct-stage cs-compare-stage">
        <div className="cs-direct-meta">
          <strong>{tx('takeCompareAll')}</strong>
          {choices.length > 1 && (
            <>
              <SegmentedControl
                size="sm"
                aria-label={tx('takeBefore')}
                value={String(compareWith)}
                options={[
                  { value: '-1', label: tx('takeBefore') },
                  ...choices
                    .filter((i) => i !== index)
                    .map((i) => ({ value: String(i), label: letter(i) })),
                ]}
                onValueChange={(v) => compare(+v)}
              />
              <SegmentedControl
                size="sm"
                aria-label={tx('after')}
                value={String(index)}
                options={choices.map((i) => ({
                  value: String(i),
                  label: letter(i),
                }))}
                onValueChange={(v) => {
                  if (+v === other) compare(index)
                  draft.setState({ preview: { id: r.id, index: +v } })
                }}
              />
            </>
          )}
          {hasRaw && (
            <Button variant="outline" size="sm" onClick={() => original(!raw)}>
              <Repeat2 />
              {tx(raw ? 'takeInScope' : 'takeOpenSource')}
            </Button>
          )}
        </div>
        <ReviewImages
          key={index + String(raw)}
          r={r}
          index={index}
          raw={raw && hasRaw}
          other={compareWith}
        />
      </div>
      {raw && hasRaw ? (
        <Button variant="outline" onClick={() => original(false)}>
          {tx('takeInScope')}
        </Button>
      ) : (
        <TakeChoice r={r} index={index} />
      )}
    </>
  )
}
