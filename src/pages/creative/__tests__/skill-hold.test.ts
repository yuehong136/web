import { describe, expect, it } from 'vitest'
import { cameraRecipe, type SkillCamera } from '@/api/creative-recipes'
import { controls, projectMove, recordMove } from '../skill-model'
import {
  boundary,
  displayCurve,
  holdCandidate,
  holdEdge,
  insertPoint,
  positionAt,
  reframe,
  releaseHold,
} from '../skill-timing'

const shot = { start: 23, end: 119 }
const timed: SkillCamera = {
  tool: 'camera/1',
  points: [
    { at: 0, x: 700, y: 600, zoom: 112 },
    { at: 4421, x: 700, y: 600, zoom: 121 },
    { at: 8842, x: 700, y: 600, zoom: 136 },
    { at: 10000, x: 700, y: 600, zoom: 136 },
  ],
}

describe('fixed holds in portable camera skills', () => {
  it('keeps an authored 12-frame hold from 14 through 288 frames and mirrors it in reverse', () => {
    const fixed = holdCandidate(timed, shot)!
    expect(cameraRecipe.parse(fixed).hold).toEqual({ edge: 'end', frames: 12 })
    expect(boundary(fixed)).toEqual(2)
    expect(
      projectMove(timed, controls(), { start: 0, end: 72 }).keys.map(
        (k) => k.at,
      ),
    ).toEqual([0, 31, 63, 71])
    const start = 31
    for (let frames = 14; frames <= 288; frames++) {
      const end = start + frames,
        range = { start, end }
      const forward = projectMove(fixed, controls(), range).keys
      expect(forward.map((k) => k.at)).toEqual([
        start,
        start + Math.round((frames - 12) / 2),
        end - 12,
        end - 1,
      ])
      expect(
        displayCurve(fixed, range).map((p) => positionAt(p.at, range)),
      ).toEqual(forward.map((k) => k.at))
      expect(
        projectMove(releaseHold(fixed, range), controls(), range).keys,
      ).toEqual(forward)
      const reverse = projectMove(
        fixed,
        { ...controls(), reverse: true },
        range,
      ).keys
      expect(reverse.map((k) => k.at)).toEqual(
        forward.map((k) => start + end - 1 - k.at).reverse(),
      )
      const flipped = { ...recordMove(reverse), hold: holdEdge(fixed, true) }
      expect(cameraRecipe.parse(flipped).hold).toEqual({
        edge: 'start',
        frames: 12,
      })
      expect(projectMove(flipped, controls(), range).keys).toEqual(reverse)
    }
    expect(projectMove(fixed, controls(), { start: 0, end: 12 }).problem).toBe(
      'skill_hold_fit',
    )
    expect(projectMove(fixed, controls(), { start: 0, end: 13 }).problem).toBe(
      'skill_collision',
    )
  })

  it('protects both ends during reframing and inserts new keys only in the moving interval', () => {
    const fixed = holdCandidate(timed, shot)!
    const changed = reframe(reframe(fixed, 3, { x: 285, y: 870 }), 2, {
      zoom: 142,
    })
    expect(changed.points.slice(2).map((p) => [p.x, p.y, p.zoom])).toEqual([
      [285, 870, 142],
      [285, 870, 142],
    ])
    expect(changed.points[1]).toEqual(fixed.points[1])
    expect(cameraRecipe.safeParse(changed).success).toBe(true)
    const inserted = insertPoint(
      displayCurve(fixed, shot),
      { ...shot, frame: 112 },
      fixed.hold,
    )!
    expect(inserted.index).toBe(1)
    expect(positionAt(inserted.points[1].at, shot)).toBe(44)
    const tight = { start: 1, end: 15, frame: 7 }
    expect(
      insertPoint(displayCurve(fixed, tight), tight, fixed.hold),
    ).toBeUndefined()
    const reverse = {
      ...recordMove(
        projectMove(fixed, { ...controls(), reverse: true }, shot).keys,
      ),
      hold: holdEdge(fixed, true),
    }
    expect(
      cameraRecipe.parse(reframe(reverse, 0, { zoom: 111 })).points[1].zoom,
    ).toBe(111)
  })

  it('can add a new stop, but never drops authored keys or accepts a moving hold', () => {
    const move = recordMove(timed.points.slice(0, 3))
    const grown = holdCandidate(move, shot)!
    expect(cameraRecipe.parse(grown).points).toHaveLength(4)
    expect(projectMove(grown, controls(), shot).keys.map((p) => p.at)).toEqual([
      23, 65, 107, 118,
    ])
    expect(holdCandidate(move, { start: 0, end: 3 })).toBeUndefined()
    expect(holdCandidate(grown, shot)).toBeUndefined()
    expect(cameraRecipe.safeParse({ ...move, hold: grown.hold }).success).toBe(
      false,
    )
    for (const hold of [
      null,
      { edge: 'start', frames: 12 },
      { edge: 'end', frames: 0 },
      { edge: 'end', frames: 288 },
      { edge: 'end', frames: 12, extra: true },
    ]) {
      expect(cameraRecipe.safeParse({ ...timed, hold }).success).toBe(false)
    }
    const relative = releaseHold(grown, shot)
    expect(relative).not.toHaveProperty('hold')
    expect(cameraRecipe.parse(relative)).toEqual(relative)
  })
})
