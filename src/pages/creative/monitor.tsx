import { useMemo, useState } from 'react'
import {
  ArrowRightLeft,
  Clapperboard,
  FilePlus,
  ListVideo,
  Plus,
  Sparkles,
  X,
} from 'lucide-react'
import type { Asset, Format } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { ASSET_DRAG, useActions } from './actions'
import { Tool, useText } from './common'
import { liveDocument } from './desk'
import { Missing, useMedia } from './media'
import { useDesk, useSession, useTimeline } from './session'
import { FPS, indexCut, timecode, type Segment } from './timeline'
import { SyncedVideo, Transport } from './transport'
import './monitor.css'

function Picture({
  item,
  frame,
  playing,
}: {
  item?: Segment
  frame: number
  playing: boolean
}) {
  const scope = useSession()
  const tx = useText()
  const { url, isError } = useMedia(scope, item?.asset)
  if (!item || !item.clip.take_id)
    return (
      <div className="cs-slate">
        {item && <small>{tx('slate')}</small>}
        <span>{item?.shot.title ?? tx('endSlate')}</span>
      </div>
    )
  if (!item.asset || isError) return <Missing />
  if (!url) return <span className="cs-loading">{tx('busy')}</span>
  const { fit, in_frame } = item.clip
  if (item.asset.kind === 'image')
    return (
      <img
        src={url}
        draggable={false}
        alt={item.shot.title}
        style={{ objectFit: fit }}
      />
    )
  return (
    <SyncedVideo
      key={item.clip.id}
      url={url}
      fit={fit}
      frame={frame - item.start + in_frame}
      playing={playing}
    />
  )
}

export function Source({ asset }: { asset: Asset }) {
  const space = useSession()
  const { url, isError } = useMedia(space, asset)
  const tx = useText()
  const actions = useActions()
  const view = useDesk((s) => s.view)
  const focus = useDesk((s) => s.focus)
  const layer = useDesk((s) => s.layer)
  const doc = useDesk((s) => s.doc)
  const target = doc.clips.find((c) => c.id === focus)
  const swap =
    view === 'board'
      ? doc.board.layers.some(
          (l) => l.kind === 'image' && l.id === layer && !l.locked,
        )
      : target && !target.locked
  const timed = asset.kind !== 'image'
  const max = asset.properties.frames
  const [start, mark] = useState(0)
  const [end, finish] = useState(max)
  const [position, move] = useState(0)
  const range = timed ? { start, frames: end - start } : undefined
  const read = (el: HTMLMediaElement) =>
    move(Math.max(0, Math.min(max - 1, Math.floor(el.currentTime * FPS))))
  return (
    <section className="cs-source">
      <header>
        <strong>{tx('source')}</strong>
        <span title={asset.name}>{asset.name}</span>
        <Tool
          label={tx('sourceClose')}
          onClick={() => space.store.getState().inspect(null)}
        >
          <X />
        </Tool>
      </header>
      <div className="cs-source-frame">
        {isError ? (
          <Missing />
        ) : (
          url &&
          (asset.kind === 'image' ? (
            <img alt={asset.name} src={url} />
          ) : asset.kind === 'video' ? (
            // eslint-disable-next-line jsx-a11y/media-has-caption -- Private source footage does not have a caption file.
            <video
              aria-label={asset.name}
              src={url}
              playsInline
              controls
              onTimeUpdate={(e) => read(e.currentTarget)}
            />
          ) : (
            // eslint-disable-next-line jsx-a11y/media-has-caption -- User-supplied source audio, no transcript is available.
            <audio
              aria-label={asset.name}
              src={url}
              controls
              onTimeUpdate={(e) => read(e.currentTarget)}
            />
          ))
        )}
      </div>
      {timed && (
        <div className="cs-source-controls">
          <code>
            {timecode(start)} – {timecode(end)}
          </code>
          <Button
            variant="ghost"
            size="sm"
            disabled={position >= end}
            onClick={() => mark(position)}
          >
            {tx('markIn')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={position < start}
            onClick={() => finish(position + 1)}
          >
            {tx('markOut')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              mark(0)
              finish(max)
            }}
          >
            {tx('reset')}
          </Button>
        </div>
      )}
      <div className="cs-source-controls">
        {swap &&
          asset.kind !== 'audio' &&
          (view !== 'board' || asset.kind === 'image') && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => actions.audition(asset, undefined, start)}
            >
              <ArrowRightLeft />
              {tx('swap')}
            </Button>
          )}
        <Button
          size="sm"
          onClick={() => actions.append(asset, undefined, undefined, range)}
        >
          <Plus />
          {tx(
            asset.kind === 'audio'
              ? 'insertSound'
              : view === 'board' && asset.kind === 'image'
                ? 'place'
                : 'append',
          )}
        </Button>
      </div>
    </section>
  )
}

function Program({ ratio }: { ratio: Format }) {
  const { store, caps, library, owner, pid } = useSession()
  const tx = useText()
  const actions = useActions()
  const timeline = useTimeline()
  const frame = useDesk((s) => s.frame)
  const playing = useDesk((s) => s.playing)
  const base = useDesk((s) => s.doc)
  const trial = useDesk((s) => s.trial)
  const [wipe, setWipe] = useState(49)
  const [over, hover] = useState(false)
  const old = useMemo(() => indexCut(base, library), [base, library])
  const current = timeline.at(frame)
  const compare = trial && old.length > 0 && old.at(frame)
  const [w, h] = caps.formats[ratio]
  useMedia(
    { owner, pid },
    playing && current && current.end - frame <= FPS
      ? timeline.video[current.index + 1]?.asset
      : undefined,
  )
  return (
    <div className="cs-program">
      <div
        className="cs-screen"
        data-over={over}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(ASSET_DRAG)) {
            e.preventDefault()
            hover(true)
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) hover(false)
        }}
        onDrop={(e) => {
          hover(false)
          const asset = library.get(e.dataTransfer.getData(ASSET_DRAG))
          if (!asset || trial) return
          e.preventDefault()
          if (current && asset.kind !== 'audio')
            actions.audition(asset, current.clip.id)
          else actions.append(asset)
        }}
      >
        {timeline.length > 0 ? (
          <div
            className="cs-picture"
            style={{
              aspectRatio: w / h,
              width: 'min(100cqw, ' + (100 * w) / h + 'cqh)',
            }}
          >
            <Picture item={current} frame={frame} playing={playing} />
            {compare && (
              <>
                <div
                  className="cs-wipe"
                  style={{ clipPath: 'inset(0 ' + (100 - wipe) + '% 0 0)' }}
                >
                  <Picture item={compare} frame={frame} playing={playing} />
                </div>
                <div className="cs-seam" style={{ left: wipe + '%' }} />
                <span className="cs-badge cs-before">{tx('before')}</span>
                <span className="cs-badge cs-after">{tx('after')}</span>
              </>
            )}
          </div>
        ) : (
          <div className="cs-empty-stage">
            <Clapperboard />
            <strong>{tx('programEmpty')}</strong>
            <span>{tx('programEmptyLead')}</span>
            <div className="cs-tools">
              <Button
                variant="outline"
                size="sm"
                onClick={() => store.setState({ left: true, mobile: 'left' })}
              >
                <FilePlus />
                {tx('addMedia')}
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  store
                    .getState()
                    .inspect(caps.planner ? 'agent' : 'recipe', true)
                }
              >
                {caps.planner ? <Sparkles /> : <ListVideo />}
                {tx(caps.planner ? 'startAgent' : 'arrange')}
              </Button>
            </div>
          </div>
        )}
      </div>
      {compare && (
        <div className="cs-wipe-controls">
          <span>{tx('before')}</span>
          <Slider
            aria-label={tx('wipe')}
            value={[wipe]}
            min={0}
            max={100}
            onValueChange={([v]) => setWipe(v)}
          />
          <span>{tx('after')}</span>
        </div>
      )}
      <Transport />
    </div>
  )
}

export function Monitor() {
  const { library } = useSession()
  const ratio = useDesk((s) => liveDocument(s).format)
  const source = library.get(
    useDesk((s) => (!s.trial && s.right === 'source' ? s.source : '')),
  )
  return (
    <div className="cs-monitor" data-dual={!!source}>
      {source && <Source key={source.id} asset={source} />}
      <Program ratio={ratio} />
    </div>
  )
}
