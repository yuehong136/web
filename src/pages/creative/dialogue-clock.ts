import { newId } from '@/api/creative'
import type { Asset, Clip, Cut } from '@/api/creative-document'
import type { Cue, Script } from '@/api/creative-script'

export const RATE = 48000
export const TICK = RATE / 24

// Use one display clock for the picker, audition and trim summary. Never
// display a non-empty sub-millisecond selection as zero.
export const secs = (n: number) =>
  Number((n / RATE).toFixed(n > 0 && n < RATE / 1000 ? 6 : 3))

// Minute clock for the 30-minute edit. Keep the subtitle export's millisecond rounding.
export function cueTime(frame: number, cue: Cue) {
  const ms = Math.round(((frame * TICK + cue.start) * 1000) / RATE)
  return new Date(ms).toISOString().slice(14, 23)
}

// Older project media only has the whole-frame duration.
export function audioSamples(asset: Asset) {
  return asset.properties.audio_samples ?? asset.properties.frames * TICK
}

export function emptyScript(): Script {
  return { scene_id: null, pins: [], lines: [] }
}

// Source and dialogue use half-open ranges. Never round a source offset to frames.
export function cueWindow(cue: Cue, start: number, end: number): Cue | null {
  const left = Math.max(cue.start, start)
  const right = Math.min(cue.end, end)
  if (right <= left) return null
  const voice = cue.voice
  const skip = left - cue.start
  const samples = voice ? Math.min(right - left, voice.samples - skip) : 0
  return {
    ...cue,
    start: left - start,
    end: right - start,
    voice:
      voice && samples > 0
        ? { ...voice, in_sample: voice.in_sample + skip, samples }
        : null,
  }
}

export function scriptWindow(
  clip: Clip,
  from: number,
  to: number,
): Pick<Clip, 'script'> {
  if (!clip.script) return {}
  const start = from * TICK
  return {
    script: {
      ...clip.script,
      lines: clip.script.lines.flatMap((line) => {
        const child = cueWindow(line, start, to * TICK)
        if (!child) return []
        return line.start < start ? [{ ...child, id: newId() }] : [child]
      }),
    },
  }
}

export function clonePlacement(
  clip: Clip,
  id = newId(),
  sceneId = clip.script?.scene_id,
): Clip {
  const copy = { ...clip, id, locked: false }
  if (clip.script)
    copy.script = {
      ...clip.script,
      scene_id: sceneId ?? null,
      lines: clip.script.lines.map((line) => ({ ...line, id: newId() })),
    }
  return copy
}

export function cueAt(clip: Clip, frame: number) {
  const sample = frame * TICK
  return clip.script?.lines.find(
    (line) => line.start < sample + TICK && line.end > sample,
  )
}

export function dialogue(doc: Pick<Cut, 'clips'>) {
  let pos = 0
  return doc.clips.flatMap((clip) => {
    const start = pos
    pos += clip.frames * TICK
    return (clip.script?.lines ?? []).map((line) => ({
      clip,
      line,
      at: start + line.start,
      until: start + line.end,
    }))
  })
}
