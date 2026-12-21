import { useEffect, useRef } from 'react'
import {
  AlertTriangle,
  Captions,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
  Repeat2,
  Scissors,
} from 'lucide-react'
import { useSession, useDesk, useTimeline } from './session'
import { type Block, type Tree } from './scene-tree'
import { useText, Tool } from './common'
import { ordinal, ScenePoster } from './scene-index'
import { timecode, type Segment } from './timeline'
import { CueStrip } from './cue-strip'
import lineStyles from './scene-lines.css?inline'
import { Monitor } from './monitor'
import { OverviewButton } from './scene-overview'
import type { SceneRun } from '@/api/creative-runs'

export type SceneFocus = { tree: Tree; block: Block; item: Segment }
function Reel({ block, item, tree }: SceneFocus) {
  const tx = useText()
  const { store } = useSession()
  const timeline = useTimeline()
  const frame = useDesk((s) => s.frame)
  const selected = useRef<HTMLButtonElement>(null)
  const progress = (100 * (frame - block.start)) / (block.end - block.start)
  useEffect(() => {
    selected.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [item.clip.id])
  return (
    <div className="cs-seq-reel">
      <div className="cs-line">
        <span>{tx('sceneMarkers')}</span>
        <span>
          {tx('unitShots', { n: block.items.length })} ·{' '}
          <code>{timecode(block.end - block.start).slice(3)}</code>
        </span>
      </div>
      <div className="cs-seq-scrub">
        <div style={{ width: Math.min(100, Math.max(0, progress)) + '%' }} />
        {/* eslint-disable-next-line no-restricted-syntax -- Native range overlays the full scene scrub track and exposes frame values. */}
        <input
          type="range"
          aria-label={tx('sceneMarkers')}
          aria-valuetext={timecode(frame)}
          min={block.start}
          max={block.end - 1}
          value={frame}
          onChange={(e) => {
            const next = e.target.valueAsNumber
            store.getState().move(next, timeline.at(next)?.clip.id)
          }}
        />
      </div>
      <div className="cs-seq-takes">
        {block.items.map((s) => {
          const active = s.clip.id === item.clip.id
          return (
            <button
              type="button"
              key={s.clip.id}
              aria-label={tx('sceneCutTitle', {
                n: s.index + 1,
                title: s.shot.title,
              })}
              aria-current={active ? 'true' : undefined}
              ref={active ? selected : null}
              onClick={() => store.getState().move(s.start, s.clip.id)}
              style={{ flexGrow: Math.sqrt(s.clip.frames) }}
            >
              {/* Keep short reels and the playhead mounted through viewport changes.
                  Long scenes still fetch posters only near the visible range. */}
              <ScenePoster item={s} eager={active || block.items.length <= 8} />
              <span>
                <code>{ordinal(s.index)}</code>
                {s.clip.locked && (
                  <LockKeyhole aria-label={tx('sceneClipLocked')} />
                )}
                {!!s.clip.script?.lines.length && (
                  <Captions aria-label={tx('sceneLines')} />
                )}
                {tree.risks.has(s.clip.id) && (
                  <AlertTriangle
                    className="cs-seq-warn"
                    aria-label={tx('sceneOnlyRisks')}
                  />
                )}
              </span>
              <strong>{s.shot.title}</strong>
              {active && (
                <i
                  style={{
                    left: (100 * (frame - s.start)) / s.clip.frames + '%',
                  }}
                />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function SceneViewer({
  tree,
  block,
  item,
  focus,
  runs,
}: SceneFocus & { focus: boolean; runs?: SceneRun[] }) {
  const tx = useText()
  const { store, sharedBranch } = useSession()
  const lines = useDesk((s) => s.scenePane === 'sceneLines')
  const loop = useDesk((s) => s.loop)
  const i = tree.blocks.indexOf(block)
  const go = (delta: number) => {
    const next = tree.blocks[i + delta]
    if (next) store.getState().move(next.start, next.items[0].clip.id)
  }
  const toggle = () => {
    if (!loop?.cue && loop?.start === block.start && loop.end === block.end)
      store.setState({ loop: null, playing: false })
    else
      store.setState({
        frame: block.start,
        playing: true,
        focus: block.items[0].clip.id,
        loop: { start: block.start, end: block.end },
      })
  }
  return (
    <section className="cs-seq-view" aria-label={tx('sceneControls')}>
      <div className="cs-seq-title">
        <div>
          <small title={block.episode?.title}>
            {block.episode?.title ?? tx('scenes')}
          </small>
          <strong title={block.scene?.title ?? item.shot.title}>
            {block.scene?.title ?? item.shot.title}
          </strong>
        </div>
        {!focus && !sharedBranch && (
          <OverviewButton tree={tree} block={block} runs={runs} />
        )}
        <Tool label={tx('scenePrevious')} disabled={!i} onClick={() => go(-1)}>
          <ChevronLeft />
        </Tool>
        <Tool
          label={tx('sceneNext')}
          disabled={i >= tree.blocks.length - 1}
          onClick={() => go(1)}
        >
          <ChevronRight />
        </Tool>
        <Tool
          label={tx('sceneWatch')}
          active={
            !loop?.cue && loop?.start === block.start && loop.end === block.end
          }
          onClick={toggle}
        >
          <Repeat2 />
        </Tool>
        <Tool
          label={tx('sceneJump')}
          onClick={() => store.getState().setView('cut')}
        >
          <Scissors />
        </Tool>
      </div>
      <Monitor />
      {lines && <style>{lineStyles}</style>}
      {!focus &&
        (lines ? (
          <CueStrip item={item} />
        ) : (
          <Reel tree={tree} block={block} item={item} />
        ))}
    </section>
  )
}
