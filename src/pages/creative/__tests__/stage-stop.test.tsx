import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { t } from 'i18next'
import { afterEach, expect, it, vi } from 'vitest'
import type { ActingScore } from '@/api/creative-stage'
import type { PerformanceTake } from '@/api/creative-performance'
import { emptyTake } from '@/pages/creative/stage/curves'
import { cueFor } from '@/pages/creative/stage/director-cue'
import {
  arrival,
  defaultScore,
  fitStop,
  landed,
  stops,
} from '@/pages/creative/stage/motion-ops'
import { ScoreFields } from '@/pages/creative/stage/motion-options'
import {
  acting,
  gazeChoices,
  moveFor,
  plainMove,
  standsAt,
} from '@/pages/creative/stage/takes'

afterEach(() => vi.unstubAllGlobals())

const shot: PerformanceTake = { ...emptyTake(120), prop: 'left' }
const text = { label: 'A', note: 'A' }
const step = (start: number, end = 120) => ({ start, end, x: 0, z: 0, yaw: 0 })
const walked = (last: number): PerformanceTake => ({
  ...shot,
  contacts: {
    version: 'contacts/1',
    floor: {
      L: [step(0, 30), step(last)],
      R: [step(0, 60), step(last - 26)],
      clearance: 60,
    },
  },
})

it('offers only the frames a walk can stop at', () => {
  const way = (action: ActingScore['action'], travel_cm = 80) => ({
    action,
    travel_cm,
  })
  expect(stops(shot, way('approach'))).toEqual({ first: 30, last: 119 })
  expect(stops(shot, way('walk', 118))).toEqual({ first: 40, last: 119 })
  expect(stops(shot, way('cross'))).toEqual({ first: 30, last: 100 })
  expect(stops(shot, way('approach'), true)).toEqual({ first: 52, last: 119 })
  expect(stops(shot, way('bow'))).toBeNull()
  // Four steps do not fit into a shot of 36 frames.
  expect(stops(emptyTake(36), way('walk', 118))).toBeNull()
  expect(fitStop(shot, way('approach'), 12)).toBe(30)
  expect(fitStop(shot, way('approach'), undefined)).toBeUndefined()
  expect(fitStop(shot, way('bow'), 60)).toBeUndefined()
  expect([arrival(120, 'approach'), arrival(120, 'cross')]).toEqual([119, 55])
  expect(arrival(120, 'cross', 44)).toBe(44)
})

it('leaves the request alone until a stop is set', () => {
  const plain = moveFor(shot, 'approach', plainMove())
  expect(plain).not.toHaveProperty('arrive')
  expect(standsAt(shot, plain, 'new', false)).toBeUndefined()
  expect(gazeChoices(120, undefined)).toEqual(['early', 'stop'])
  const early = moveFor(shot, 'approach', { ...plainMove(), arrive: 77 })
  expect(early.arrive).toBe(77)
  expect(standsAt(shot, early, 'new', false)).toBe(77)
  expect(gazeChoices(120, 77)).toEqual(['early', 'stop', 'late'])
  expect(gazeChoices(120, 106)).toEqual(['early', 'stop'])
  // Another action has no stop, and forgets nothing the director set.
  expect(
    moveFor(shot, 'bow', { ...plainMove(), arrive: 77 }),
  ).not.toHaveProperty('arrive')
})

it('keeps the hand behind the walk', () => {
  const usual = cueFor('cross', 120)
  expect(usual).toEqual({ action: 'cross', touch: 72 })
  const move = moveFor(shot, 'cross', { ...plainMove(), arrive: 90 })
  expect(move.touch).toBeGreaterThanOrEqual(92)
  expect(move.touch).toBeLessThanOrEqual(111)
  expect(standsAt(shot, move, 'new', false)).toBeUndefined()
})

it('reads the stop of kept footsteps instead of asking for one', () => {
  const source = walked(76)
  expect(landed(source.contacts?.floor)).toBe(77)
  expect(landed(shot.contacts?.floor)).toBeUndefined()
  const move = moveFor(
    source,
    'approach',
    { ...plainMove(), arrive: 50 },
    'source',
  )
  expect(move).not.toHaveProperty('arrive')
  expect(standsAt(source, move, 'source', false)).toBe(77)
  // The walking model is still moving when its last foot is down.
  expect(standsAt(source, move, 'source', true)).toBe(90)
  expect(standsAt(walked(118), move, 'source', false)).toBeUndefined()
})

it('acts on the way and again after the stop', () => {
  for (const style of ['calm', 'urgent'] as const) {
    const whole = acting(shot, style, text).accents
    const early = acting(shot, style, text, 90, 78).accents
    const way = early.slice(0, whole.length),
      stand = early.slice(whole.length)
    expect(way.every((a) => a.frame < 78)).toBe(true)
    expect(stand.length).toBeGreaterThan(0)
    expect(stand.every((a) => a.frame > 82 && a.frame <= 114)).toBe(true)
    // Too little is left after this one for a beat to swell and fade.
    expect(acting(shot, style, text, 90, 108).accents).toHaveLength(
      whole.length,
    )
  }
})

it('moves the stop along when a longer way needs more steps', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  let last: ActingScore = { ...defaultScore('approach'), arrive: 30 }
  function Form() {
    const [value, set] = useState(last)
    return (
      <ScoreFields
        take={shot}
        value={value}
        onChange={(next) => {
          last = next
          set(next)
        }}
      />
    )
  }
  await act(async () => root.render(<Form />))
  const field = (key: string) =>
    host.querySelector<HTMLInputElement>(
      `input[aria-label="${t('creative.' + key)}"]`,
    )!
  const type = (key: string, value: string) =>
    act(async () => {
      const input = field(key)
      input.focus()
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.blur()
    })
  expect(field('pgStopFrame').value).toBe('30')
  await type('pgTravel', '110')
  expect(last).toMatchObject({ travel_cm: 110, arrive: 40 })
  await type('pgStopFrame', '500')
  expect(last.arrive).toBe(119)
  await act(async () => root.unmount())
  host.remove()
})
