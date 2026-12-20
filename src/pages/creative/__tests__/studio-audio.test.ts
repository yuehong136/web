import { afterEach, expect, it, vi } from 'vitest'
import { StudioAudio, playWindow, shortAudio } from '../studio-audio'
import { audio } from './studio-fixtures'

const item = { start: 9600, offset: 9601, samples: 64512, volume: 175 }
afterEach(() => vi.unstubAllGlobals())

it('uses sample timing and skips late samples instead of starting a late dub', () => {
  expect(playWindow(item, 0)).toEqual({
    delay: 0.2,
    offset: 9601 / 48000,
    duration: 1.344,
    gain: 1.75,
  })
  expect(playWindow(item, 10000)).toEqual({
    delay: 0,
    offset: 10001 / 48000,
    duration: 64112 / 48000,
    gain: 1.75,
  })
  expect(playWindow(item, 74112)).toBeUndefined()
  expect(shortAudio(audio)).toBe(true)
  expect(shortAudio({ ...audio, kind: 'video' })).toBe(false)
  expect(
    shortAudio({ ...audio, properties: { ...audio.properties, frames: 7200 } }),
  ).toBe(false)
})

it('shares the decoding work and stops scheduled sources on a loop or unmount', async () => {
  const nodes: Array<{
    start: ReturnType<typeof vi.fn>
    stop: ReturnType<typeof vi.fn>
  }> = []
  const decodeAudioData = vi.fn().mockResolvedValue({})
  const gain = {
    gain: { value: 1, setTargetAtTime: vi.fn() },
    connect: vi.fn(),
    disconnect: vi.fn(),
  }
  const close = vi.fn().mockResolvedValue(undefined)
  class Context {
    currentTime = 1
    createGain() {
      return gain
    }
    decodeAudioData = decodeAudioData
    createBufferSource() {
      const n = {
        start: vi.fn(),
        stop: vi.fn(),
        connect: () => gain,
        disconnect: vi.fn(),
      }
      nodes.push(n)
      return n
    }
    close = close
  }
  vi.stubGlobal('AudioContext', Context)
  const bus = new StudioAudio()
  bus.unlock()
  const proxy = { arrayBuffer: async () => new ArrayBuffer(2) } as Blob
  const [a, b] = await Promise.all([bus.decode(proxy), bus.decode(proxy)])
  expect(a).toBe(b)
  expect(decodeAudioData).toHaveBeenCalledTimes(1)
  bus.anchor(0, performance.now() + 200)
  const stop = bus.follow(a!, item)
  expect(gain.gain.value).toBe(1.75)
  expect(nodes[0].start).toHaveBeenCalledWith(1.2, 9601 / 48000, 1.344)
  bus.anchor(10000, performance.now() + 200)
  expect(nodes[0].stop).toHaveBeenCalledOnce()
  expect(nodes[1].start).toHaveBeenCalledWith(1, 10001 / 48000, 64112 / 48000)
  stop()
  const audition = bus.schedule(a!, item, item.start)!
  audition.level(125)
  expect(gain.gain.setTargetAtTime).toHaveBeenCalledWith(1.25, 1, 0.008)
  expect(nodes[2].start).toHaveBeenCalledTimes(1)
  expect(nodes).toHaveLength(3)
  audition.stop()
  audition.level(85)
  expect(gain.gain.setTargetAtTime).toHaveBeenCalledTimes(1)
  expect(nodes[1].stop).toHaveBeenCalledOnce()
  bus.release()
  expect(close).toHaveBeenCalledOnce()
})

it('grants exclusive audition without allowing stale cleanup to silence the next recording', () => {
  const bus = new StudioAudio(),
    first = vi.fn(),
    second = vi.fn()
  const release = bus.claim(first)
  bus.claim(second)
  expect(first).toHaveBeenCalledOnce()
  release()
  expect(second).not.toHaveBeenCalled()
  bus.claim()
  expect(second).toHaveBeenCalledOnce()
})
