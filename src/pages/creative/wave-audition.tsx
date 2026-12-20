import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import type { Asset } from '@/api/creative-document'
import type { Voice } from '@/api/creative-script'
import { Tool, useText } from './common'
import { audioSamples, RATE, TICK } from './dialogue-clock'
import { useMedia, Waveform } from './media'
import { shortAudio, type Listening } from './studio-audio'
import { useSession } from './session'

type Props = { asset: Asset; text: string; voice?: Voice }
const seconds = (s: number) => Number((s / RATE).toFixed(4))
export function Recording(props: Props) {
  return (
    <Audition
      key={[
        props.asset.id,
        props.voice?.in_sample,
        props.voice?.samples,
        props.voice?.volume === 0,
      ].join('-')}
      {...props}
    />
  )
}

function Audition({ asset, voice, text }: Props) {
  const session = useSession(),
    tx = useText()
  const { store, audio } = session
  const offset = voice?.in_sample ?? 0
  const samples = voice?.samples ?? audioSamples(asset)
  const volume = voice?.volume ?? 100
  const [at, seek] = useState(0)
  const [request, play] = useState<{ from: number; buffered: boolean } | null>(
    null,
  )
  const current = useRef<Listening | null>(null)
  const gain = useEffectEvent(() => volume)
  const [failed, fail] = useState(false)
  const element = useRef<HTMLAudioElement>(null)
  const release = useRef<(() => void) | null>(null)
  // A receipt may contain dozens of takes. Fetch only on explicit audition.
  const { url, blob, isError, refetch } = useMedia(
    session,
    request ? asset : undefined,
  )
  const buffered = !!request?.buffered
  const active = !!request && !isError && !!volume
  const stop = () => {
    release.current?.()
    release.current = null
    play(null)
  }
  const start = (from: number) => {
    store.setState({ playing: false })
    const context = audio.unlock()
    if (isError) void refetch()
    release.current?.()
    release.current = audio.claim(() => play(null))
    fail(false)
    play({ from, buffered: !!context && shortAudio(asset) })
  }
  useEffect(() => () => release.current?.(), [])
  useEffect(() => {
    current.current?.level(volume)
  }, [volume])
  useEffect(() => {
    if (!request || !blob || !url) return
    let off = false,
      raf = 0
    let handle: Listening | undefined
    const el = element.current
    const { from } = request
    const done = () => {
      if (off) return
      seek(0)
      stop()
    }
    const step = () => {
      if (off || !handle) return
      const next = from + Math.max(0, handle.elapsed())
      if (next >= samples || (!buffered && el?.ended)) return done()
      seek(next)
      raf = requestAnimationFrame(step)
    }
    async function begin() {
      if (buffered) {
        const buffer = await audio.decode(blob!)
        if (off) return
        if (buffer)
          handle = audio.schedule(
            buffer,
            { start: 0, offset, samples, volume: gain() },
            from,
          )
      } else if (el) {
        audio.level(el, gain())
        el.currentTime = (offset + from) / RATE
        await el.play()
        if (off) return
        handle = {
          level: (value) => audio.level(el, value),
          stop: () => el.pause(),
          elapsed: () => Math.round(el.currentTime * RATE) - offset - from,
        }
      }
      if (!handle) throw new Error('playback_failed')
      current.current = handle
      if (!buffered) handle.level(gain())
      step()
    }
    void begin().catch(() => {
      if (!off) {
        fail(true)
        stop()
      }
    })
    return () => {
      off = true
      cancelAnimationFrame(raf)
      current.current = null
      handle?.stop()
      el?.pause()
    }
  }, [audio, buffered, blob, url, offset, samples, request])
  const span = tx('lineDuration', { n: seconds(samples) })
  const stamp = tx('lineDuration', { n: seconds(at) })
  const label = tx(active ? 'voicePause' : 'lineListen') + ' · ' + text
  return (
    <div className="cs-listen">
      <div className="cs-listen-row">
        <Tool
          label={label}
          disabled={!volume}
          active={active}
          onClick={() => (active ? stop() : start(at >= samples ? 0 : at))}
        >
          {active ? <Pause /> : <Play />}
        </Tool>
        <div className="cs-listen-wave">
          <Waveform
            asset={asset}
            from={offset / TICK}
            frames={samples / TICK}
          />
          <span style={{ width: (100 * at) / samples + '%' }} />
          {/* eslint-disable-next-line no-restricted-syntax -- A transparent range must fill exactly the SVG bounds, without a padded text-field wrapper or visible thumb. */}
          <input
            type="range"
            min={0}
            max={samples}
            step={1}
            aria-label={tx('voicePosition') + ' · ' + text}
            aria-valuetext={stamp + ' / ' + span}
            value={at}
            onKeyDown={(e) => {
              const dir =
                e.key === 'ArrowRight' || e.key === 'ArrowUp'
                  ? 1
                  : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
                    ? -1
                    : 0
              if (!dir || e.altKey) return
              e.preventDefault()
              e.stopPropagation()
              const next = Math.min(
                samples,
                Math.max(0, at + dir * (e.shiftKey ? RATE : TICK)),
              )
              seek(next)
              if (active) {
                if (next >= samples) stop()
                else start(next)
              }
            }}
            onChange={(e) => {
              const next = e.currentTarget.valueAsNumber
              seek(next)
              if (active) {
                if (next >= samples) stop()
                else start(next)
              }
            }}
          />
        </div>
      </div>
      <div className="cs-listen-time">
        <small title={asset.name}>
          {active && !blob
            ? tx('loadingMedia')
            : volume === 0
              ? tx('voiceMuted')
              : asset.origin.kind === 'voice'
                ? tx('runSpeakLabel')
                : asset.name}
        </small>
        <code title={tx('lineSamples', { n: samples })}>
          {seconds(at)} / {span}
        </code>
      </div>
      {request && url && !buffered && (
        // eslint-disable-next-line jsx-a11y/media-has-caption -- The waveform controls this local audio, with the adjacent script as transcript.
        <audio ref={element} src={url} preload="auto" hidden />
      )}
      {(failed || isError) && (
        <small role="alert">
          {tx(isError ? 'media_offline' : 'playback_failed')}
        </small>
      )}
    </div>
  )
}
