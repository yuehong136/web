import { describe, expect, it } from 'vitest'
import { newId } from '@/api/creative'
import { cutSchema } from '@/api/creative-document'
import { audio, documentA, library } from './studio-fixtures'
import { clonePlacement, dialogue, emptyScript } from '../dialogue-clock'
import { validateEdit } from '../edit-policy'
import { indexCut, split, trim } from '../timeline'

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
