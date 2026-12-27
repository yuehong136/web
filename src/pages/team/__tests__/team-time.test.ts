import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { teamTime } from '../utils'

const HOUR = 3600
const now = Date.UTC(2026, 11, 27, 5, 30)
/** The clock of a server on Asia/Shanghai, `seconds` ago, without a zone. */
const localDate = (seconds: number) =>
  new Date(now - seconds * 1000 + 8 * HOUR * 1000).toISOString().slice(0, 19)
const utcDate = (seconds: number) =>
  new Date(now - seconds * 1000).toISOString().slice(0, 19)

beforeEach(() => vi.useFakeTimers({ now }))
afterEach(() => vi.useRealTimers())

it.each([60, 3 * HOUR, 40 * 24 * HOUR])(
  'reads the date as the UTC time it is, %s seconds ago',
  (ago) => {
    const time = teamTime({
      update_date: utcDate(ago),
      // Counted to the server's own clock, which is eight hours ahead.
      delta_seconds: ago + 8 * HOUR,
    })
    expect(time).toBe(now - ago * 1000)
    expect(teamTime({ update_date: utcDate(ago).replace('T', ' ') })).toBe(time)
  },
)

it('goes by the seconds for a date the server wrote by its own clock', () => {
  expect(
    teamTime({ update_date: localDate(2 * HOUR), delta_seconds: 2 * HOUR }),
  ).toBe(now - 2 * HOUR * 1000)
})

it('does not take a clock that is a little ahead for another time zone', () => {
  expect(
    teamTime({ update_date: utcDate(-30), delta_seconds: 8 * HOUR - 30 }),
  ).toBe(now + 30_000)
})

it('knows no time without a date', () => {
  expect(teamTime({})).toBeNaN()
})
