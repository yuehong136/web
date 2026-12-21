import {
  useState,
  type ReactNode,
  type CSSProperties,
  type RefObject,
} from 'react'
import { useStore } from 'zustand'
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Pause,
  Play,
  Repeat,
  ScanSearch,
  SplitSquareHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import type { Feedback, ScreenInfo, Screening } from '@/api/creative-reviews'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Problem, Tool, useText } from './common'
import { clamp, FPS, timecode } from './timeline'
import { Brushes, Drawing } from './screening-drawing'
import { ScreeningDifference } from './screening-difference'
import { brushCapacity, stamp, type ScreenStore } from './screening-model'
import { draftDifference } from './board-difference'
import { useScreeningClock } from './use-screening-clock'
import styles from './screening-player.css?inline'

type Reel = { source: string; screen: ScreenInfo; name?: string }
type PickNote = (n: Feedback) => void
function Rail({
  store,
  roots,
  choose,
}: {
  store: ScreenStore
  roots: Feedback[]
  choose: PickNote
}) {
  const tx = useText()
  const frame = useStore(store, (s) => s.frame)
  const range = useStore(store, (s) => s.spot ?? s.range)
  const selected = useStore(store, (s) => s.selected)
  const [hover, peek] = useState<number>()
  const { frames, seek } = store.getState()
  const last = frames - 1
  const pct = (n: number) => (100 * n) / Math.max(1, last) + '%'
  const from = range?.start ?? 0
  const seconds = Math.max(1, Math.ceil(frames / FPS / 7))
  return (
    <div
      className="rv-rail"
      style={
        {
          '--cursor': pct(frame),
          '--step': pct(seconds * FPS),
        } as CSSProperties
      }
    >
      <fieldset className="rv-marks" aria-label={tx('rvMarkers')}>
        {roots.map((n) => (
          <button
            key={n.id}
            type="button"
            aria-pressed={n.id === selected}
            title={stamp(n) + ' · ' + n.body}
            aria-label={stamp(n) + ' · ' + n.body}
            data-resolved={n.resolved}
            data-blocking={n.blocking}
            style={{ left: pct(n.start) }}
            onClick={() => choose(n)}
          />
        ))}
      </fieldset>
      <div className="rv-rail-bar">
        {range && (
          <b style={{ left: pct(from), width: pct(range.end - 1 - from) }} />
        )}
        {/* eslint-disable-next-line no-restricted-syntax -- The time ruler carries frame ticks, a selection and markers outside the shared slider track. */}
        <input
          type="range"
          aria-label={tx('rvRuler')}
          aria-valuetext={timecode(frame)}
          min={0}
          max={last}
          step={1}
          value={frame}
          onChange={(e) => seek(e.currentTarget.valueAsNumber)}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect()
            peek(
              clamp(
                Math.round(((e.clientX - box.left) * last) / box.width),
                0,
                last,
              ),
            )
          }}
          onPointerLeave={() => peek(undefined)}
          onPointerCancel={() => peek(undefined)}
        />
        {hover !== undefined && (
          <code
            style={{ left: 'clamp(3rem, ' + pct(hover) + ', 100% - 3rem)' }}
          >
            {timecode(hover)}
          </code>
        )}
      </div>
    </div>
  )
}
function Transport({
  store,
  roots,
  choose,
  muted,
  mute,
  edit,
  children,
}: {
  store: ScreenStore
  roots: Feedback[]
  choose: PickNote
  muted: boolean
  mute: () => void
  edit: boolean
  children?: ReactNode
}) {
  const tx = useText()
  const frame = useStore(store, (s) => s.frame)
  const playing = useStore(store, (s) => s.playing)
  const range = useStore(store, (s) => s.range)
  const loop = useStore(store, (s) => s.loop)
  const previewing = useStore(store, (s) => !!s.spot)
  const locked = useStore(store, (s) => !!s.reply || s.posting)
  const { seek, frames, toggle, mark } = store.getState()
  const marks = useStore(store, (s) => s.marks.length)
  const canLoop = !!range && range.end - range.start > 1
  return (
    <div className="rv-deck">
      <Rail store={store} roots={roots} choose={choose} />
      <div className="rv-deck-controls">
        <div className="rv-row">
          <Tool
            label={tx(playing ? 'playing' : 'play')}
            shortcut="Space"
            className="rv-play"
            onClick={toggle}
          >
            {playing ? <Pause /> : <Play />}
          </Tool>
          <Tool
            label={tx('prevFrame')}
            shortcut="←"
            disabled={frame === 0}
            onClick={() => seek(frame - 1)}
          >
            <ChevronLeft />
          </Tool>
          <Tool
            label={tx('nextFrame')}
            shortcut="→"
            disabled={frame === frames - 1}
            onClick={() => seek(frame + 1)}
          >
            <ChevronRight />
          </Tool>
          <code title={tx('rvFullTime', { time: timecode(frames) })}>
            {timecode(frame)}
            <span> / {timecode(frames)}</span>
          </code>
        </div>
        <div className="rv-row">
          {edit && (
            <>
              <Tool
                disabled={locked}
                label={tx('markIn')}
                shortcut="I"
                aria-keyshortcuts="I"
                active={frame === range?.start}
                onClick={() => mark('in')}
              >
                <b>{tx('rvKeyIn')}</b>
              </Tool>
              <Tool
                disabled={locked}
                label={tx('markOut')}
                shortcut="O"
                aria-keyshortcuts="O"
                active={frame + 1 === range?.end}
                onClick={() => mark('out')}
              >
                <b>{tx('rvKeyOut')}</b>
              </Tool>
              {range && !locked && (
                <Tool
                  label={tx('rvClear')}
                  disabled={!!marks}
                  onClick={() => store.setState({ range: null, loop: false })}
                >
                  <X />
                </Tool>
              )}
            </>
          )}
          <Tool
            label={tx(
              previewing ? 'rvStopCut' : canLoop ? 'rvLoop' : 'rvLoopOne',
            )}
            active={previewing || (loop && canLoop)}
            disabled={!canLoop && !previewing}
            onClick={() => {
              if (previewing) return seek(frame)
              store.setState({ loop: !loop })
              if (!loop && range) seek(range.start, true)
            }}
          >
            <Repeat />
          </Tool>
          <Tool label={tx(muted ? 'unmute' : 'mute')} onClick={mute}>
            {muted ? <VolumeX /> : <Volume2 />}
          </Tool>
          {children}
        </div>
      </div>
    </div>
  )
}
function Picture({
  reel,
  video,
  monitor,
  fail,
  children,
  track,
}: {
  reel: Reel
  video: RefObject<HTMLVideoElement | null>
  monitor?: 'audible' | 'silent'
  fail: () => void
  children?: ReactNode
  track?: string
}) {
  const { screen, name, source } = reel
  return (
    <div className="rv-pane">
      <div
        className="rv-aperture"
        style={{ '--ratio': screen.width / screen.height } as CSSProperties}
      >
        {screen.kind === 'review' ? (
          <video
            aria-label={screen.title}
            ref={video}
            src={source}
            preload="auto"
            playsInline
            muted
            onError={fail}
          >
            <track
              kind="captions"
              srcLang="und"
              src={track}
              default={!!track}
            />
          </video>
        ) : (
          <img
            src={source}
            draggable={false}
            alt={screen.title}
            onError={fail}
          />
        )}
        {children}
      </div>
      {name && (
        <span className="rv-label">
          {monitor && (monitor === 'audible' ? <Volume2 /> : <VolumeX />)}
          {name}
        </span>
      )}
    </div>
  )
}
export function ScreeningPlayer({
  reel,
  other,
  store,
  roots,
  edit,
  choose,
  children,
  track,
  focusNote,
}: {
  focusNote: () => void
  reel: Reel
  other?: Reel & { screen: Screening }
  store: ScreenStore
  roots: Feedback[]
  edit: boolean
  choose: PickNote
  children?: ReactNode
  track?: string
}) {
  const muted = useStore(store, (s) => s.muted)
  const [mix, selectMix] = useState<'a' | 'b'>('b')
  const comparing =
    other?.screen.kind === 'review' && reel.screen.kind === 'review'
  const ended = useStore(
    store,
    (s) => !!other && s.frame >= other.screen.frames,
  )
  const listenA = comparing && mix === 'a'
  const silent = muted || (listenA && ended)
  const indicator = silent ? 'silent' : 'audible'
  const { player, reference, failure, fail } = useScreeningClock(
    store,
    reel.source,
    silent ? 'off' : listenA ? 'a' : 'b',
    other?.source,
  )
  const [hidden, hide] = useState(false)
  const [mode, setMode] = useState<'pair' | 'wipe' | 'diff'>('pair')
  const [ratio, wipeTo] = useState(50)
  const tx = useText()
  const screen = reel.screen
  const fits =
    other &&
    other.screen.width * screen.height === other.screen.height * screen.width
  const match =
    other &&
    screen.kind === 'board' &&
    other.screen.kind === 'board' &&
    other.screen.width === screen.width &&
    other.screen.height === screen.height
  const wipe = !!fits && mode === 'wipe'
  const pixels = match && mode === 'diff'
  const canMark = useStore(
    store,
    (s) => !s.reply && !s.posting && brushCapacity(s.marks) >= 4,
  )
  const first = other && (
    <Picture
      reel={other}
      video={reference}
      monitor={listenA ? indicator : undefined}
      fail={() => fail(true)}
    >
      {ended && (
        <output className="rv-end">
          {tx(listenA ? 'rvAudioEnded' : 'rvPastEnd')}
        </output>
      )}
    </Picture>
  )
  const controls = (
    <Brushes
      store={store}
      hidden={hidden}
      toggle={() => hide((current) => !current)}
      edit={edit && !wipe}
    />
  )
  return (
    <section
      className="rv-player"
      data-inspect={!!pixels}
      aria-label={tx('rvScreen')}
    >
      <style>{styles}</style>
      <div className="rv-player-tools">
        {other && (
          <div className="rv-row">
            {fits ? (
              <SegmentedControl
                size="sm"
                className="rv-modes"
                value={mode === 'diff' && !match ? 'pair' : mode}
                onValueChange={setMode}
                aria-label={tx('rvSwitch')}
                options={[
                  { value: 'pair', icon: <Columns2 />, label: tx('rvPair') },
                  {
                    value: 'wipe',
                    icon: <SplitSquareHorizontal />,
                    label: tx('rvWipe'),
                  },
                  ...(match
                    ? [
                        {
                          value: 'diff' as const,
                          icon: <ScanSearch />,
                          label: tx('rvDiff'),
                        },
                      ]
                    : []),
                ]}
              />
            ) : (
              <small>{tx('rvDifferentFormat')}</small>
            )}
            {comparing && (
              <SegmentedControl
                className="rv-mixes"
                size="sm"
                value={mix}
                onValueChange={selectMix}
                aria-label={tx('rvSoundSource')}
                options={[
                  { value: 'a', label: tx('rvSoundA') },
                  { value: 'b', label: tx('rvSoundB') },
                ]}
              />
            )}
            <small className="rv-sync">
              {tx(
                pixels
                  ? 'rvNoMarks'
                  : screen.kind === 'board'
                    ? 'rvSyncBoard'
                    : 'rvSync',
              )}
            </small>
          </div>
        )}
        {!pixels && controls}
      </div>
      {pixels ? (
        <ScreeningDifference
          key={other.source + '|' + reel.source}
          a={other.source}
          b={reel.source}
          onMark={
            edit && canMark
              ? (area) => {
                  if (
                    !draftDifference(store, area, screen.width, screen.height)
                  )
                    return
                  hide(false)
                  setMode('pair')
                  focusNote()
                }
              : undefined
          }
          width={screen.width}
          height={screen.height}
        >
          {children}
        </ScreeningDifference>
      ) : (
        <>
          <div
            className="rv-projector"
            data-pair={!!other && !wipe}
            data-wide={
              !!other &&
              screen.width > screen.height &&
              other.screen.width > other.screen.height
            }
            data-wipe={wipe}
            style={{ '--wipe': ratio + '%' } as CSSProperties}
          >
            {first}
            <Picture
              reel={{ ...reel, name: other ? reel.name : undefined }}
              video={player}
              track={track}
              monitor={comparing && !listenA ? indicator : undefined}
              fail={() => fail(true)}
            >
              <Drawing
                store={store}
                roots={roots}
                ratio={screen.width / screen.height}
                edit={edit && !wipe}
                hidden={hidden}
              />
            </Picture>
            {wipe && (
              <div className="rv-pane rv-wipe-zone">
                <div
                  className="rv-aperture"
                  style={
                    { '--ratio': screen.width / screen.height } as CSSProperties
                  }
                >
                  <div className="rv-splitter" />
                  {/* eslint-disable-next-line no-restricted-syntax -- The entire image acts as a keyboard-accessible wipe surface. */}
                  <input
                    className="rv-wipe"
                    aria-label={tx('rvWipe')}
                    type="range"
                    min={0}
                    max={100}
                    value={ratio}
                    onChange={(e) => wipeTo(Number(e.currentTarget.value))}
                  />
                </div>
              </div>
            )}
          </div>
          {failure && (
            <Problem reason="playback_failed" dismiss={() => fail(false)} />
          )}
          {screen.kind === 'review' ? (
            <Transport
              store={store}
              roots={roots}
              choose={choose}
              muted={muted}
              mute={() => store.setState({ muted: !muted })}
              edit={edit}
            >
              {children}
            </Transport>
          ) : (
            <div className="rv-still">
              <code>
                {screen.width} × {screen.height}
              </code>
              {children}
            </div>
          )}
        </>
      )}
    </section>
  )
}
