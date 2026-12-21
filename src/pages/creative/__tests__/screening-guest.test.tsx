import { act } from 'react'
import { t } from 'i18next'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { newId } from '@/api/creative'
import { APIError } from '@/api/client'
import { newSecret } from '@/api/creative-team'
import { guestReview, type GuestRoom } from '@/api/creative-reviews'
import { ScreeningGuest } from '../screening-guest'
import { ROUTES } from '@/constants'

const link = newId(),
  secret = newSecret()
const item: GuestRoom = {
  title: 'Waves',
  serial: 1,
  kind: 'board',
  width: 500,
  height: 300,
  frames: 1,
  state: 'open',
  notes: [],
  alias: 'Viewer',
  feedback: false,
  expires_at: new Date(Date.now() + 3600000).toISOString(),
  updated_at: 'now',
}
let host: HTMLDivElement, root: Root, cache: QueryClient
const revoke = vi.fn()
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'URL',
    class extends URL {
      static override createObjectURL = () => 'blob:review'
      static override revokeObjectURL = revoke
    },
  )
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.spyOn(guestReview, 'media').mockResolvedValue(new Blob(['bytes']))
})
afterEach(async () => {
  await act(async () => root.unmount())
  cache.clear()
  host.remove()
  window.history.replaceState({}, '', '/')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  revoke.mockClear()
})
async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20))
  })
}
async function show(key: string) {
  const path = ROUTES.SCREENING + '/' + link + '#' + key
  window.history.replaceState({}, '', path)
  await act(async () =>
    root.render(
      <QueryClientProvider client={cache}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route
              path={ROUTES.SCREENING + '/:link'}
              element={<ScreeningGuest />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await settle()
  await settle()
}
it('scrubs the fragment, keeps a read-only pass closed to posting and releases the image when revoked', async () => {
  const open = vi
    .spyOn(guestReview, 'room')
    .mockResolvedValueOnce(item)
    .mockRejectedValue(new APIError(404, 'MISSING', 'studio_not_found'))
  await show(secret)
  expect(window.location.hash).toBe('')
  expect(open.mock.calls[0][0]).toEqual({ link, secret })
  expect(host.textContent).toContain(item.title)
  expect(host.querySelector('textarea')).toBeNull()
  expect(host.querySelector('img')?.src).toBe('blob:review')
  expect(
    cache
      .getQueryCache()
      .getAll()
      .map((q) => q.queryHash)
      .join(''),
  ).not.toContain(secret)
  await act(async () => {
    await cache.invalidateQueries({
      queryKey: ['studio-screen', link],
      exact: false,
      predicate: (q) => q.queryKey.length === 3,
    })
  })
  await settle()
  expect(host.querySelector('img')).toBeNull()
  expect(host.textContent).not.toContain(item.title)
  expect(revoke).toHaveBeenCalledWith('blob:review')
})
it('never probes a room or uses session authentication for an incomplete link', async () => {
  const open = vi.spyOn(guestReview, 'room')
  await show('missing')
  expect(open).not.toHaveBeenCalled()
  expect(guestReview.media).not.toHaveBeenCalled()
})
it('reveals drawing and text only for a writable room', async () => {
  vi.spyOn(guestReview, 'room').mockResolvedValue({ ...item, feedback: true })
  await show(secret)
  const input = host.querySelector('textarea')!
  expect(input.placeholder).toBe(t('creative.rvWriteBoard'))
  expect(input.getAttribute('aria-label')).toBe(input.placeholder)
  expect(host.querySelector('[role=radiogroup]')).not.toBeNull()
  expect(host.querySelector('.rv-compose [aria-pressed]')).toBeNull()
})

it('allows range shortcuts from the scrubber without hijacking cursor keys or typing in the draft', async () => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(
    () => undefined,
  )
  vi.spyOn(guestReview, 'room').mockResolvedValue({
    ...item,
    kind: 'review',
    frames: 72,
    feedback: true,
  })
  await show(secret)
  expect(host.querySelector('textarea')?.placeholder).toBe(
    t('creative.rvWrite'),
  )
  const slider = host.querySelector<HTMLInputElement>('input[type=range]')!
  const press = (el: HTMLElement, key: string) =>
    el.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key }),
    )
  const scrub = (v: string) => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(slider, v)
    slider.dispatchEvent(new Event('input', { bubbles: true }))
  }
  act(() => {
    slider.focus()
    scrub('12')
  })
  act(() => {
    expect(press(slider, 'i')).toBe(false)
    scrub('35')
  })
  act(() => {
    expect(press(slider, 'o')).toBe(false)
    expect(press(slider, 'ArrowRight')).toBe(true)
  })
  const input = host.querySelector('textarea')!
  expect(input.placeholder).toBe(t('creative.rvWriteSpan'))
  act(() => {
    expect(press(input, 'i')).toBe(true)
  })
  expect(host.querySelector('.rv-compose code')?.textContent).toBe(
    '00:00:00:12 – 00:00:01:11',
  )
})
