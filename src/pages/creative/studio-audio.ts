import type { Asset } from '@/api/creative-document'
import { RATE, audioSamples } from './dialogue-clock'

export type PlaySpan = {
  start: number
  offset: number
  samples: number
  volume: number
}
export type Listening = {
  stop: () => void
  elapsed: () => number
  level: (volume: number) => void
}

// Only decode small audio proxies into RAM. A long scoring track or the
// soundtrack of a video streams from its media element instead.
export function shortAudio(asset: Asset) {
  return asset.kind === 'audio' && audioSamples(asset) <= RATE * 30
}

export function playWindow(item: PlaySpan, now: number) {
  const elapsed = Math.max(0, now - item.start)
  if (elapsed >= item.samples || !item.volume) return
  return {
    delay: Math.max(0, item.start - now) / RATE,
    offset: (item.offset + elapsed) / RATE,
    duration: (item.samples - elapsed) / RATE,
    gain: item.volume / 100,
  }
}

// One audio graph per mounted project. Neither a provider URL nor any decoded
// audio is persisted. The only owners of short buffers are the proxy blobs.
export class StudioAudio {
  private context?: AudioContext
  private buffers = new WeakMap<Blob, Promise<AudioBuffer>>()
  private gains = new WeakMap<HTMLMediaElement, GainNode>()
  private audition?: () => void
  private position = 0
  private stamp = 0
  private followers = new Set<() => void>()

  // Anchor to the transport at play and on each loop pass. A late decode
  // skips the lost samples instead of replaying the start of the sentence.
  anchor(sample: number, stamp: number) {
    this.position = sample
    this.stamp = stamp
    for (const next of this.followers) next()
  }
  follow(buffer: AudioBuffer, item: PlaySpan) {
    let record: Listening | undefined
    const sync = () => {
      record?.stop()
      const time = Math.round(
        (Math.max(0, performance.now() - this.stamp) * RATE) / 1000,
      )
      record = this.schedule(buffer, item, this.position + time)
    }
    this.followers.add(sync)
    sync()
    return () => {
      record?.stop()
      this.followers.delete(sync)
    }
  }

  // Call inside a user gesture, before any asynchronous media loads.
  unlock() {
    if (typeof AudioContext === 'undefined') return
    try {
      const context = (this.context ??= new AudioContext({
        latencyHint: 'interactive',
      }))
      if (context.state === 'suspended') void context.resume().catch(() => {})
      return context
    } catch {
      return
    }
  }

  claim(stop?: () => void) {
    const old = this.audition
    this.audition = stop
    if (old && old !== stop) old()
    return () => {
      if (this.audition === stop) this.audition = undefined
    }
  }

  decode(blob: Blob) {
    const context = this.context
    if (!context) return
    const current = this.buffers.get(blob)
    if (current) return current
    const pending = blob
      .arrayBuffer()
      .then((data) => context.decodeAudioData(data))
    this.buffers.set(blob, pending)
    void pending.catch(() => this.buffers.delete(blob))
    return pending
  }

  schedule(
    buffer: AudioBuffer,
    item: PlaySpan,
    now: number,
  ): Listening | undefined {
    const context = this.context
    const span = playWindow(item, now)
    if (!span || !context || context.state === 'closed') return
    const gain = context.createGain()
    gain.gain.value = span.gain
    const node = context.createBufferSource()
    node.buffer = buffer
    node.connect(gain).connect(context.destination)
    const at = context.currentTime + span.delay
    const cleanup = () => {
      node.disconnect()
      gain.disconnect()
      node.onended = null
    }
    node.onended = cleanup
    node.start(at, span.offset, span.duration)
    return {
      level: (volume) => {
        // Ramp only the gain. Recreating the source would restart the spoken line.
        if (node.onended)
          gain.gain.setTargetAtTime(volume / 100, context.currentTime, 0.008)
      },
      stop: () => {
        if (node.onended) {
          node.stop()
          cleanup()
        }
      },
      elapsed: () =>
        node.onended
          ? Math.floor((context.currentTime - at) * RATE)
          : Math.ceil(span.duration * RATE),
    }
  }

  level(element: HTMLMediaElement, volume: number) {
    const context = this.context
    let gain = this.gains.get(element)
    if (volume > 100 && context && !gain) {
      const source = context.createMediaElementSource(element)
      gain = context.createGain()
      source.connect(gain).connect(context.destination)
      this.gains.set(element, gain)
    }
    if (gain) {
      element.volume = 1
      gain.gain.value = volume / 100
    } else element.volume = Math.min(1, volume / 100)
  }

  release() {
    this.claim()
    this.followers.clear()
    void this.context?.close().catch(() => {})
    this.context = undefined
    this.gains = new WeakMap()
    this.buffers = new WeakMap()
  }
}
