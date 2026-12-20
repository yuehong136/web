import { describe, expect, it } from 'vitest'
import { newId } from '@/api/creative'
import { assetSchema, cutSchema } from '@/api/creative-document'
import { audio, documentA, library } from './studio-fixtures'
import { clonePlacement, dialogue, emptyScript, secs } from '../dialogue-clock'
import { attachAudio } from '../scene-edits'
import { libraryOf } from '../desk'
import { validateEdit } from '../edit-policy'
import { indexCut, split, trim } from '../timeline'

it('shows the same milliseconds for old whole-frame recordings and precise audio without losing very short excerpts', () => {
  expect(secs(38000)).toBe(0.792)
  expect(secs(64512)).toBe(1.344)
  expect(secs(1)).toBeGreaterThan(0)
})

function withLine() {
  const doc = structuredClone(documentA)
  doc.clips[0].script = {
    ...emptyScript(),
    lines: [
      {
        id: newId(),
        text: 'Wait',
        speaker: 'Wind',
        subtitle: true,
        start: 840,
        end: 100840,
        voice: {
          asset_id: audio.id,
          volume: 82,
          in_sample: 700,
          samples: 96000,
        },
      },
    ],
  }
  return doc
}
describe('Dialogue follows the use, not the shared shot', () => {
  it('preserves old cuts and new optional placement fields on round-trip', () => {
    for (const doc of [documentA, withLine()])
      expect(cutSchema.parse(doc)).toEqual(doc)
    expect(() =>
      cutSchema.parse({ ...documentA, book: { future: [] } }),
    ).toThrow()
  })
  it('preserves the partial final frame of a short voice all the way to validation', () => {
    const recording = assetSchema.parse({
      ...audio,
      id: newId(),
      properties: { ...audio.properties, frames: 19, audio_samples: 39168 },
    })
    const doc = withLine()
    const lines = doc.clips[0].script!.lines
    lines[0] = attachAudio(lines[0], recording, 360)
    expect(lines[0].voice?.samples).toBe(38808)
    const sources = libraryOf([...library.values(), recording])
    validateEdit(documentA, doc, sources)
    lines[0].voice!.samples++
    expect(() => validateEdit(documentA, doc, sources)).toThrow('invalid_sound')
    const legacy = { ...audio, properties: { ...audio.properties, frames: 19 } }
    expect(attachAudio(lines[0], legacy).voice?.samples).toBe(38000)
  })
  it('carries a split across different frame and sample clocks with no replay or gap', () => {
    const doc = withLine()
    const edit = split(doc, indexCut(doc, library).video[0], 24)
    validateEdit(doc, edit.document, library)
    const [first, next] = dialogue(edit.document)
    expect([first.at, first.until, next.at, next.until]).toEqual([
      840, 48000, 48000, 100840,
    ])
    expect(next.line.id).not.toEqual(first.line.id)
    expect(first.line.voice?.samples).toBe(47160)
    expect(next.line.voice).toMatchObject({ in_sample: 47860, samples: 48840 })
    expect(next.clip.id).toBe(edit.focus)
  })
  it('leaves the source untouched on independent duplication or trim', () => {
    const doc = withLine(),
      clip = doc.clips[0]
    const copy = clonePlacement(clip)
    expect(copy.script?.lines[0].id).not.toEqual(clip.script?.lines[0].id)
    const shot = indexCut(doc, library).video[0]
    const next = trim(doc, shot, 'in', 3, library)
    expect(dialogue(next)[0].line.voice?.in_sample).toBe(5860)
    expect(dialogue(doc)[0].line.voice?.in_sample).toBe(700)
    expect(() => trim(doc, shot, 'in', 59, library)).toThrow('cue_cut')
  })
  it('protects a locked shot even when it previously had no script', () => {
    const doc = structuredClone(documentA)
    doc.clips[0].locked = true
    expect(() => validateEdit(doc, withLine(), library)).toThrow(
      'placement_locked',
    )
  })
  it('blocks overlapping and out-of-source edits', () => {
    const doc = withLine()
    const lines = doc.clips[0].script!.lines
    lines.push({ ...lines[0], id: newId() })
    expect(() => validateEdit(documentA, doc, library)).toThrow('invalid_cue')
    lines.pop()
    lines[0].voice!.in_sample = 300000
    expect(() => validateEdit(documentA, doc, library)).toThrow('invalid_sound')
  })
})
