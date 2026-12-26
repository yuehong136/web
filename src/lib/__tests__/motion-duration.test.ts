import { afterEach, expect, it } from 'vitest'
import { motionDuration } from '../motion-duration'

const root = document.documentElement
afterEach(() => root.removeAttribute('style'))

it.each([
  ['200ms', 200],
  // As the production build shortens them.
  ['.2s', 200],
  [' 0.28s', 280],
  ['0s', 0],
  ['', 0],
])('reads %j as %i ms', (value, expected) => {
  root.style.setProperty('--motion-panel', value)
  expect(motionDuration('--motion-panel')).toBeCloseTo(expected)
})
