import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useState,
  type CSSProperties,
} from 'react'
import { Pause, Play, Repeat2 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { creative } from '@/api/creative'
import type { Asset, Cut } from '@/api/creative-document'
import type { Shoot, ShootModel } from '@/api/creative-shoots'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Problem, Tool, useText } from './common'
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
import { TakeNext } from './take-next'

const Proof = lazy(() =>
  import('./board').then((m) => ({ default: m.BoardProof })),
)
export function Picture({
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
function CanvasProof() {
  const { data } = useSession()
  const { board } = data.revision.document
  const source = useSetup((s) => s.source)
  const text = useSetup((s) => s.text)
  const row = useSetup((s) => s.samples[s.sample])
  const layers = board.layers.map((l) => {
    if (l.id === source.id && l.kind === 'image' && row.picture_id)
      return { ...l, asset_id: row.picture_id }
    if (l.id === text && row.caption) return { ...l, text: row.caption }
    return l
  })
  return (
    <Suspense>
      <Proof board={{ ...board, layers }} zoom={1} />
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
  const region = !s.history && activeRegion(s)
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
              <CanvasProof />
            ) : (
              <>
                <Picture
                  asset={source.asset}
                  frame={frame + (source.clip?.in_frame ?? 0)}
                  fit={source.clip?.fit}
                  playing={playing}
                  transform={style}
                />
                {camera && !s.history && <Cross />}
                {region && <InkOverlay />}
              </>
            )}
          </div>
        </div>
        {region && <InkTools />}
        {region && <small className="cs-mark-hint">{tx('takeInkHint')}</small>}
      </div>
      {source.clip && !s.history && <TakeStrip grab={grab} busy={busy} />}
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

// Compare with the placement used at approval time, including its source
// offset and original crop. An old result never writes to the new revision.
function useOriginal(r: Shoot) {
  const { pid, owner, data } = useSession()
  const rid = r.scope.direction.revision_id
  const current = rid === data.revision.id
  const earlier = useQuery({
    queryKey: ['creative', owner, 'revision', pid, rid],
    queryFn: ({ signal }) => creative.revision(pid, rid, signal),
    enabled: !current,
    staleTime: Infinity,
    retry: false,
  })
  return current
    ? { doc: data.revision.document, error: null }
    : { doc: earlier.data?.document, error: earlier.error }
}

function ReviewImages({
  r,
  index,
  raw,
  other,
  doc,
  board,
}: {
  r: Shoot
  index: number
  raw: boolean
  other: number
  doc: Cut
  board: boolean
}) {
  const tx = useText()
  const { library, caps } = useSession()
  const {
    scope: { direction: d, action, track, source_id },
  } = r
  const result = r.items[index]
  const before = library.get(source_id ?? '')
  const asset = library.get((raw ? result.raw_id : result.asset_id) ?? '')
  const otherAsset = library.get(r.items[other]?.asset_id ?? '')
  const clip = doc.clips.find((c) => c.id === d.target_id)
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
    track === 'v1' && !raw
      ? caps.formats[doc.format]
      : board
        ? caps.formats[doc.board.format]
        : [asset?.properties.width ?? 1, asset?.properties.height ?? 1]
  const compareDesign = (i: number, image?: Asset) => {
    const layers = doc.board.layers.map((l) => {
      if (i < 0) return l
      if (l.id === d.target_id && l.kind === 'image' && image)
        return { ...l, asset_id: image.id }
      const caption = d.variants[i]?.caption
      return l.id === d.text_id && l.kind === 'text' && caption
        ? { ...l, text: caption }
        : l
    })
    return (
      <Suspense>
        <Proof board={{ ...doc.board, layers }} zoom={1} />
      </Suspense>
    )
  }
  const compose = board && action === 'edit'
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
          raw ? undefined : compose ? (
            compareDesign(other, otherAsset)
          ) : otherAsset ? (
            <Picture asset={otherAsset} frame={frame} playing={playing} />
          ) : action === 'layout' ? (
            compareDesign(-1)
          ) : (
            <Picture
              asset={before}
              frame={(clip?.in_frame ?? 0) + d.start + frame}
              playing={playing}
              fit={clip?.fit}
            />
          )
        }
        after={
          compose ? (
            compareDesign(index, asset)
          ) : (
            <Picture asset={asset} frame={frame} playing={playing} />
          )
        }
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

export function TakeReview({
  r,
  index,
  models,
  reveal,
}: {
  r: Shoot
  index: number
  models: ShootModel[]
  reveal: () => void
}) {
  const tx = useText(),
    draft = useTake()
  const { doc, error } = useOriginal(r)
  const [layer, solo] = useState(false)
  const boardEdit = r.scope.track === 'board' && r.scope.action === 'edit'
  const [raw, original] = useState(false)
  const [other, compare] = useState(-1)
  const choices = r.items.flatMap((it, i) => (it.asset_id ? [i] : []))
  const compareWith = other === index ? -1 : other
  const hasRaw = !!r.items[index].raw_id
  const { scope } = r
  const d = scope.direction
  const clip = doc?.clips.find((c) => c.id === d.target_id)
  const shot = clip && doc?.shots.find((s) => s.id === clip.shot_id)
  const name =
    scope.track === 'board' ? tx('board') : (shot?.title ?? tx('clip'))
  const range =
    scope.track === 'v1'
      ? tc(scope.start) + ' – ' + tc(scope.start + d.end - d.start - 1)
      : ''
  return (
    <>
      <div className="cs-direct-stage cs-compare-stage">
        <div className="cs-direct-meta">
          <div className="cs-compare-origin" title={name}>
            <strong>
              {tx('vLabel', { n: scope.number })} · {name}
            </strong>
            {range && <code>{range}</code>}
          </div>
          {choices.length > 1 && !(raw && hasRaw) && (
            <div className="cs-compare-sides">
              <span>{tx('takeLeft')}</span>
              <SegmentedControl
                size="sm"
                aria-label={tx('takeLeft')}
                value={String(compareWith)}
                options={[
                  { value: '-1', label: tx('takeBefore') },
                  ...choices
                    .filter((i) => i !== index)
                    .map((i) => ({ value: String(i), label: letter(i) })),
                ]}
                onValueChange={(v) => compare(+v)}
              />
              <span>{tx('takeRight')}</span>
              <SegmentedControl
                size="sm"
                aria-label={tx('takeRight')}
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
            </div>
          )}
          {boardEdit && (
            <Button variant="outline" size="sm" onClick={() => solo(!layer)}>
              <Repeat2 />
              {tx(layer ? 'board' : 'takePlate')}
            </Button>
          )}
          {hasRaw && (
            <Button variant="outline" size="sm" onClick={() => original(!raw)}>
              <Repeat2 />
              {tx(raw ? 'takeInScope' : 'takeOpenSource')}
            </Button>
          )}
        </div>
        {error ? (
          <Problem reason={error} />
        ) : !doc ? (
          <output>{tx('loading')}</output>
        ) : (
          <ReviewImages
            key={String(raw && hasRaw)}
            doc={doc}
            board={r.scope.action === 'layout' || (boardEdit && !layer)}
            r={r}
            index={index}
            raw={raw && hasRaw}
            other={compareWith}
          />
        )}
      </div>
      {raw && hasRaw ? (
        <Button variant="outline" onClick={() => original(false)}>
          {tx('takeInScope')}
        </Button>
      ) : (
        <TakeChoice r={r} index={index}>
          <TakeNext receipt={r} index={index} models={models} reveal={reveal} />
        </TakeChoice>
      )}
    </>
  )
}
