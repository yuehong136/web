import { useEffect, useRef, useState, useMemo } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react'
import type { Asset, Sound } from '@/api/creative-document'
import { Tool, useText } from './common'
import { liveDocument } from './desk'
import { dialogue, TICK } from './dialogue-clock'
import { shortAudio } from './studio-audio'
import { useMedia } from './media'
import { useDesk, useSession, useTimeline } from './session'
import { clamp, duration, FPS, timecode } from './timeline'

export function useClock(stage = false) {
  const { store, audio } = useSession()
  const playing = useDesk((s) => s.playing)
  const timeline = useTimeline()
  const loop = useDesk((s) => (stage || s.view === 'scenes' ? s.loop : null))
  useEffect(() => {
    if (!playing) return
    const start = performance.now()
    const initial = store.getState().frame
    const length = timeline.length
    const focusAt = (frame: number) => timeline.at(frame)?.clip.id ?? ''
    store.setState({ focus: focusAt(initial) })
    let raf = 0,
      pass = 0
    audio.anchor(initial * TICK, start)
    const tick = (stamp: number) => {
      const s = store.getState()
      if (!s.playing) return
      const absolute =
        initial + Math.floor((Math.max(0, stamp - start) * FPS) / 1000)
      const frame =
        loop && absolute >= loop.end
          ? loop.start + ((absolute - loop.start) % (loop.end - loop.start))
          : absolute
      if (loop && absolute >= loop.end) {
        const size = loop.end - loop.start
        const cycle = Math.floor((absolute - loop.start) / size)
        if (cycle !== pass) {
          pass = cycle
          audio.anchor(
            loop.start * TICK,
            start + ((cycle * size + loop.start - initial) * 1000) / FPS,
          )
        }
      }
      if (frame >= length) {
        store.setState({
          playing: false,
          frame: Math.max(0, length - 1),
          focus: focusAt(length - 1),
        })
        return
      }
      if (frame !== s.frame) store.setState({ frame, focus: focusAt(frame) })
      raf = requestAnimationFrame(tick)
    }
    const pause = () => {
      if (document.hidden) store.setState({ playing: false })
    }
    document.addEventListener('visibilitychange', pause)
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [store, playing, timeline, loop, audio])
  return () => {
    const state = store.getState()
    const length = duration(liveDocument(state))
    if (length)
      store.setState({
        playing: !state.playing,
        frame:
          !state.playing && state.frame >= length - 1
            ? (state.loop?.start ?? 0)
            : state.frame,
      })
  }
}

function useFollow(playing: boolean, frame: number, url?: string) {
  const { store } = useSession()
  const ref = useRef<HTMLMediaElement | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || !url) return
    return () => el.pause()
  }, [url])
  useEffect(() => {
    const el = ref.current
    if (!el || !url) return
    const sync = () => {
      const seconds = Math.max(0, frame / FPS)
      if (!playing && !el.paused) el.pause()
      if (
        el.readyState >= 1 &&
        Math.abs(el.currentTime - seconds) > (playing ? 0.12 : 0.001)
      )
        el.currentTime = seconds
      if (playing && el.paused && !el.ended) {
        void el.play().catch((error) => {
          if (
            error?.name !== 'AbortError' &&
            store.getState().playing &&
            el.isConnected
          )
            store.setState({ failure: 'playback_failed', playing: false })
        })
      }
    }
    sync()
    el.addEventListener('loadedmetadata', sync)
    return () => el.removeEventListener('loadedmetadata', sync)
  }, [playing, frame, url, store])
  return ref
}

export function SyncedVideo({
  url,
  frame,
  playing,
  fit,
  crop = 500,
}: {
  url: string
  frame: number
  playing: boolean
  fit: 'contain' | 'cover'
  crop?: number
}) {
  const ref = useFollow(playing, frame, url)
  return (
    <video
      ref={(el) => {
        ref.current = el
      }}
      src={url}
      muted
      playsInline
      preload="auto"
      style={{
        objectFit: fit,
        objectPosition: crop / 10 + '% ' + crop / 10 + '%',
      }}
    />
  )
}

type SoundPlacement = Pick<Sound, 'volume' | 'in_frame' | 'frames' | 'start'>

function BufferedSound({ blob, item }: { blob: Blob; item: SoundPlacement }) {
  const { audio, store } = useSession()
  useEffect(() => {
    let cancel = false,
      unfollow: (() => void) | undefined
    const failed = () => {
      if (!cancel && store.getState().playing)
        store.setState({ failure: 'playback_failed', playing: false })
    }
    const pending = audio.decode(blob)
    if (!pending) failed()
    else
      void pending
        .then((buffer) => {
          if (cancel || !store.getState().playing) return
          unfollow = audio.follow(buffer, {
            start: Math.round(item.start * TICK),
            offset: Math.round(item.in_frame * TICK),
            samples: Math.round(item.frames * TICK),
            volume: item.volume,
          })
        })
        .catch(failed)
    return () => {
      cancel = true
      unfollow?.()
    }
  }, [audio, store, blob, item])
  return null
}
function Voice({
  item,
  asset,
  frame,
  playing,
}: {
  item: SoundPlacement
  asset: Asset
  frame: number
  playing: boolean
}) {
  const space = useSession()
  const { url, blob, isError } = useMedia(space, asset)
  const buffered = shortAudio(asset) && typeof AudioContext !== 'undefined'
  const on = frame >= item.start && frame < item.start + item.frames
  const ref = useFollow(
    playing && on,
    item.in_frame + Math.max(0, frame - item.start),
    buffered ? undefined : url,
  )
  useEffect(() => {
    if (ref.current && playing) space.audio.level(ref.current, item.volume)
  }, [ref, space.audio, playing, item.volume, url])
  useEffect(() => {
    if (isError && playing && on)
      space.store.setState({ failure: 'media_offline', playing: false })
  }, [space, isError, playing, on])
  if (buffered)
    return playing && blob ? <BufferedSound blob={blob} item={item} /> : null
  return url ? (
    // eslint-disable-next-line jsx-a11y/media-has-caption -- Nonvisual mixer input, controlled by the transport.
    <audio
      ref={(el) => {
        ref.current = el
      }}
      src={url}
      preload="auto"
    />
  ) : null
}

export function Transport() {
  const tx = useText()
  const { library, store } = useSession()
  const clock = useTimeline()
  const frame = useDesk((s) => s.frame)
  const playing = useDesk((s) => s.playing)
  const [muted, mute] = useState(false)
  const loop = useDesk((s) => (s.view === 'scenes' ? s.loop : null))
  const doc = useDesk(liveDocument)
  const audio = useMemo(
    () => [
      ...doc.audio,
      ...dialogue(doc).flatMap(({ line, at }) => {
        const v = line.voice
        return v
          ? [
              {
                id: line.id,
                asset_id: v.asset_id,
                volume: v.volume,
                start: at / TICK,
                in_frame: v.in_sample / TICK,
                frames: v.samples / TICK,
              },
            ]
          : []
      }),
    ],
    [doc],
  )
  const pos = clock.at(frame)
  const jump = (f: number) =>
    store.getState().move(f, clock.at(f)?.clip.id ?? '')
  function step(delta: number) {
    jump(clamp(frame + delta, 0, clock.length - 1))
  }
  function travel(direction: number) {
    const i = pos?.index ?? clock.video.length
    jump(
      clock.video[clamp(i + direction, 0, clock.video.length - 1)]?.start ?? 0,
    )
  }
  const disabled = !clock.length
  return (
    <div className="cs-transport">
      {!muted &&
        audio
          .filter(
            (a) =>
              a.volume > 0 &&
              (!loop ||
                (a.start < loop.end && a.start + a.frames > loop.start)) &&
              frame + FPS >= a.start &&
              frame < a.start + a.frames &&
              library.has(a.asset_id),
          )
          .map((a) => (
            <Voice
              key={a.id}
              item={a}
              asset={library.get(a.asset_id)!}
              frame={frame}
              playing={playing}
            />
          ))}
      <code>
        {timecode(frame)} <span>/ {timecode(clock.length)}</span>
      </code>
      <div className="cs-tools">
        <Tool
          label={tx('prev')}
          disabled={!pos?.index && !frame}
          onClick={() => travel(-1)}
        >
          <SkipBack />
        </Tool>
        <Tool
          label={tx('prevFrame')}
          disabled={!frame}
          onClick={() => step(-1)}
        >
          <ChevronLeft />
        </Tool>
        <Tool
          label={tx(playing ? 'playing' : 'play')}
          variant="default"
          className="cs-play rounded-radius-full"
          shortcut="Space"
          disabled={disabled}
          onClick={() => {
            store.setState({
              playing: !playing,
              frame:
                !playing && frame >= clock.length - 1
                  ? (store.getState().loop?.start ?? 0)
                  : frame,
            })
          }}
        >
          {playing ? <Pause /> : <Play />}
        </Tool>
        <Tool
          label={tx('nextFrame')}
          disabled={frame >= clock.length - 1}
          onClick={() => step(1)}
        >
          <ChevronRight />
        </Tool>
        <Tool
          label={tx('next')}
          disabled={!pos || pos.index === clock.video.length - 1}
          onClick={() => travel(1)}
        >
          <SkipForward />
        </Tool>
      </div>
      <div className="cs-tools">
        <Tool
          label={tx(muted ? 'unmute' : 'mute')}
          onClick={() => mute(!muted)}
          disabled={!audio.length}
        >
          {muted ? <VolumeX /> : <Volume2 />}
        </Tool>
      </div>
    </div>
  )
}
