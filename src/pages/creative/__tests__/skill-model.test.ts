import { describe, it, expect } from 'vitest'
import type { SkillCamera } from '@/api/creative-recipes'
import {
  projectMove,
  stampedLabel,
  recordMove,
  controls,
  fillTitles,
  compatible,
  initialKnobs,
  motionPreview,
  makeEdition,
  demoRecipe,
  pack,
  supporting,
} from '../skill-model'
import { frameSlot, insertPoint } from '../skill-timing'
import { createShoot } from '../shoot-store'
import type { Subject } from '../direction'

const move: SkillCamera = {
  tool: 'camera/1',
  points: [
    { at: 0, x: 100, y: 350, zoom: 125 },
    { at: 5000, x: 500, y: 500, zoom: 200 },
    { at: 10000, x: 600, y: 560, zoom: 110 },
  ],
}
const source = {
  id: 'a',
  number: 1,
  clip: { id: 'a' },
  asset: { id: 'source' },
  start: 2,
  length: 72,
  size: [1280, 720],
  locked: false,
  name: 'First',
} as Subject
describe('reusable Studio actions', () => {
  it('retimes integer keyframes reversibly and refuses quantization loss', () => {
    for (let span = 3; span <= 288; span++) {
      const range = { start: 15, end: 15 + span }
      const direct = projectMove(move, controls(), range)
      const mirror = projectMove(
        move,
        { ...controls(), reverse: true, mirror: true },
        range,
      )
      expect(mirror.keys.map((k) => k.at)).toEqual(
        direct.keys.map((k) => range.end - 1 - (k.at - range.start)).reverse(),
      )
      expect(mirror.keys.map((k) => k.x)).toEqual([400, 500, 900])
      expect(
        projectMove(recordMove(direct.keys), controls(), range).keys,
      ).toEqual(direct.keys)
    }
    expect(projectMove(move, controls(), { start: 12, end: 14 }).problem).toBe(
      'skill_collision',
    )
    expect(
      projectMove(
        {
          ...move,
          points: [
            ...move.points.slice(0, 2),
            { ...move.points[2], zoom: 240 },
          ],
        },
        { ...controls(), strength: 150 },
        { start: 0, end: 20 },
      ).problem,
    ).toBe('skill_zoom')
  })
  it('keeps values literal and separates a title from a layer or shot id', () => {
    const recipe = {
      tool: 'title/1' as const,
      patterns: ['X {text} Y', '{text}'],
    }
    expect(fillTitles(recipe, '$&')).toEqual(['X $& Y', '$&'])
    expect(compatible(recipe, source)).toBe(false)
    const layer = {
      ...source,
      clip: undefined,
      layer: { kind: 'text', text: 'Private wording' },
    } as Subject
    const draft = initialKnobs(layer, recipe)
    expect(draft.value).toBe('Private wording')
    expect(
      motionPreview(recipe, draft, layer, { start: 0, end: 1 }).titles[0],
    ).toBe('X Private wording Y')
    expect(JSON.stringify(makeEdition(pack('Cover', recipe)))).not.toContain(
      draft.value,
    )
    expect(compatible(move, layer)).toBe(false)
  })
  it('keeps preview controls separate from manual keyframes and model prompts', () => {
    const store = createShoot(source, 0, [])
    const manual = store.getState().keys
    const range = store.getState().range
    const plan = motionPreview(
      move,
      { ...initialKnobs(source, move), strength: 50 },
      source,
      range,
    )
    expect(store.getState().keys).toBe(manual)
    expect(plan.keys[1].zoom).toBe(150)
    const guide = { tool: 'choreo/1' as const, guide: 'A note' }
    expect(demoRecipe('look/1', guide)).toEqual({ tool: 'look/1', guide: '' })
    expect(
      supporting(
        [
          {
            id: 'a',
            provider: 'example',
            name: 'AI',
            instance: 'local',
            routes: ['whole'],
          },
        ],
        guide,
      ),
    ).toHaveLength(0)
    expect(
      motionPreview(guide, initialKnobs(source, guide), source, range).error,
    ).toBe('skill_value')
  })
})

describe('visible frame timing', () => {
  it('matches every frame of a four second shot and retains other imported fractions', () => {
    const range = { start: 15, end: 111 }
    const handle = frameSlot(move.points, 1, range)!
    expect(handle.position(15 + 84)).toBe(8842)
    for (let i = 0; i < 96; i++) {
      const points = move.points.map((p, n) =>
        n === 1 ? { ...p, at: handle.position(15 + i) } : p,
      )
      const projected = projectMove({ ...move, points }, controls(), range)
      expect(projected.keys[1].at).toBe(15 + Math.min(94, Math.max(1, i)))
    }
    expect(frameSlot(move.points, 0, range)?.position(70)).toBe(0)
    expect(frameSlot(move.points, 2, range)?.position(70)).toBe(10000)
    expect(frameSlot(move.points, 1, { start: 0, end: 2 })?.locked).toBe(true)
  })
  it('uses the playhead to add a key, or bisects a free interval', () => {
    const w = { start: 10, end: 106, frame: 65 }
    const added = insertPoint(move.points, w)!
    expect(added.index).toBe(2)
    expect(
      projectMove({ ...move, points: added.points }, controls(), w).keys.map(
        (p) => p.at,
      ),
    ).toEqual([10, 58, 65, 105])
    const split = insertPoint(move.points, { ...w, frame: w.start })!
    expect(
      projectMove({ ...move, points: split.points }, controls(), w).keys.map(
        (p) => p.at,
      ),
    ).toEqual([10, 34, 58, 105])
    expect(
      insertPoint(move.points, { start: 22, end: 25, frame: 23 }),
    ).toBeUndefined()
    expect(move.points.length).toEqual(3)
  })
  it('shows the actual starter name in an approval or receipt', () => {
    expect(stampedLabel({ id: 'choreo', tool: 'choreo/1' })).toBe('skChoreo')
    expect(stampedLabel({ id: 'd'.repeat(32), tool: 'look/1' })).toBe('skLook')
  })
})
