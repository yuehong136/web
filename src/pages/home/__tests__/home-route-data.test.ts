import { QueryClient } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { formatRelativeTime } from '@/utils/conversation-utils'
import { homeData } from '../home-route-data'

const { prime } = vi.hoisted(() => ({ prime: vi.fn() }))
vi.mock('@/lib/route-data', () => ({ prime }))

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('prepares the dates Home shows, in its language, after its requests have left', async () => {
  await setProductLanguage('zh-CN')
  vi.useFakeTimers()
  const format = vi.spyOn(Date.prototype, 'toLocaleDateString')

  homeData({
    params: {},
    url: new URL('http://localhost/home'),
    queryClient: new QueryClient(),
  })
  expect(prime).toHaveBeenCalled()
  expect(format).not.toHaveBeenCalled()

  vi.runAllTimers()
  // The same language and fields as the real thing: another combination would
  // leave the cost where it was.
  const [prepared] = format.mock.calls
  const monthAgo = Date.now() - 30 * 24 * 60 * 60 * 1000
  formatRelativeTime(monthAgo, { locale: 'zh-CN' })
  expect(format).toHaveBeenCalledTimes(2)
  expect(format.mock.calls[1]).toEqual(prepared)
})
