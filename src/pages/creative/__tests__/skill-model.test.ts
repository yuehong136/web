import { describe, it, expect } from 'vitest'
import type { SkillCamera } from '@/api/creative-recipes'
import {
  projectMove,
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
      motionPreview(recipe, draft, layer, { start: 0, end: 1, frame: 0 })
        .titles[0],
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
