import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import { ListTime } from '../list-time'

const NOW = Date.parse('2026-12-26T12:00:00Z')
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
let root: Root
let container: HTMLDivElement

beforeEach(async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  await changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.useRealTimers()
})

it('says how long ago something was at every age, never with seconds', async () => {
  const ages = [0, 5 * MINUTE, 3 * 60 * MINUTE, 2 * DAY, 45 * DAY, 800 * DAY]
  await act(async () =>
    root.render(ages.map((age) => <ListTime key={age} value={NOW - age} />)),
  )
  const times = [...container.querySelectorAll('time')]
  expect(times.map((time) => time.textContent)).toEqual([
    'Just now',
    '5 minutes ago',
    '3 hours ago',
    '2 days ago',
    '1 month ago',
    '2 years ago',
  ])
  // The exact time is one hover away.
  for (const time of times) expect(time.title).toMatch(/:\d{2}:\d{2}/)
  expect(times[3].dateTime).toBe('2026-12-24T12:00:00.000Z')
  await act(async () => changeLanguage('zh-CN'))
  expect(times[1].textContent).toBe('5分钟前')
})

it('shows the moment to the minute where that matters, and the fallback without one', async () => {
  await act(async () =>
    root.render(
      <>
        <ListTime value={NOW - 9 * DAY} format="compact" />
        {[null, undefined, Number.NaN, -1, 0].map((value) => (
          <ListTime key={String(value)} value={value} fallback="—" />
        ))}
      </>,
    ),
  )
  const [time, ...rest] = container.querySelectorAll('time')
  expect(rest).toHaveLength(0)
  expect(time.textContent).toMatch(/^12\/17, \d{2}:\d{2}$/)
  expect(container.textContent).toMatch(/—————$/)
})

it('counts days by the calendar and does not call the future "just now"', async () => {
  const at = (day: number, hour: number, minute = 0) =>
    new Date(2026, 11, day, hour, minute).getTime()
  vi.setSystemTime(at(26, 9))
  const values = [
    at(26, 9, 5), // another clock runs a little ahead
    at(26, 0, 30),
    at(25, 8),
    at(24, 18), // 39 hours ago, yet not yesterday
    new Date(2024, 11, 30).getTime(),
    at(27, 15),
  ]
  await act(async () =>
    root.render(values.map((value) => <ListTime key={value} value={value} />)),
  )
  const texts = () =>
    [...container.querySelectorAll('time')].map((time) => time.textContent)
  const spoken = {
    'en-US': [
      'Just now',
      '8 hours ago',
      'yesterday',
      '2 days ago',
      '1 year ago',
      '12/27, 15:00',
    ],
    'zh-CN': ['刚刚', '8小时前', '昨天', '前天', '1年前', '12/27 15:00'],
    'ko-KR': [
      '방금',
      '8시간 전',
      '어제',
      '그저께',
      '1년 전',
      expect.stringMatching(/^12\D+27\D+15:00$/),
    ],
  }
  for (const language of ['en-US', 'zh-CN', 'ko-KR'] as const) {
    await act(async () => changeLanguage(language))
    expect(texts()).toEqual(spoken[language])
  }
})

it('grows older while the page stays open', async () => {
  vi.useRealTimers()
  vi.useFakeTimers({
    now: NOW,
    toFake: ['Date', 'setInterval', 'clearInterval'],
  })
  await act(async () => root.render(<ListTime value={NOW} />))
  expect(container.textContent).toBe('Just now')
  await act(async () => vi.advanceTimersByTime(3 * MINUTE))
  expect(container.textContent).toBe('3 minutes ago')
  await act(async () => root.render(null))
  expect(vi.getTimerCount()).toBe(0)
})
