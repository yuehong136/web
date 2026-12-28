import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createKeptDraft } from '@/lib/kept-draft'
import { useAuthStore } from '@/stores/auth'
import type { TenantInfo, UserInfo } from '@/types/api'

interface Note {
  picture: string | null
  replaced?: Note
}

const start = vi.fn((picture: string | null, replaced?: Note): Note => ({
  picture,
  replaced,
}))
const kept = createKeptDraft(start)
const shown: Note[] = []
let root: Root
let router: ReturnType<typeof createMemoryRouter>

function Page({ picture }: { picture: string | null }) {
  shown.push(kept.use(picture))
  return null
}
const go = async (to: string | number) => {
  shown.length = 0
  await act(() =>
    typeof to === 'number' ? router.navigate(to) : router.navigate(to),
  )
  return shown.at(-1)
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  start.mockClear()
  useAuthStore.setState({ user: { id: 'a', tenant_id: 't' } as UserInfo })
  router = createMemoryRouter(
    [
      { path: '/plain', element: <Page key="plain" picture={null} /> },
      { path: '/first', element: <Page key="first" picture="first" /> },
      { path: '/second', element: <Page key="second" picture="second" /> },
      { path: '/other', element: null },
    ],
    { initialEntries: ['/other'] },
  )
  root = createRoot(document.createElement('div'))
  await act(async () =>
    root.render(
      <StrictMode>
        <RouterProvider router={router} />
      </StrictMode>,
    ),
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  router.dispose()
  kept.clear()
  useAuthStore.setState({ user: null, tenant: null, token: null })
  vi.unstubAllGlobals()
})

it('keeps one draft until an entry brings a picture for the first time', async () => {
  const plain = await go('/plain')
  await go('/other')
  expect(await go('/plain')).toBe(plain)
  const first = await go('/first')
  expect(first).toEqual({ picture: 'first', replaced: plain })
  const second = await go('/second')
  expect(second?.replaced).toBe(first)
  // Back and forward are coming back; the same link again is an arrival.
  expect(await go(-1)).toBe(second)
  expect(await go(1)).toBe(second)
  expect((await go('/first'))?.replaced).toBe(second)
  expect(start).toHaveBeenCalledTimes(4)
})

it('counts an entry the page stayed open for as seen', async () => {
  const first = await go('/first')
  await go('/first')
  await go('/other')
  expect(await go(-1)).toBe(first)
})

it('outlives a renewed token', async () => {
  const mine = await go('/plain')
  await go('/other')
  useAuthStore.setState({ token: 'renewed' })
  expect(await go('/plain')).toBe(mine)
})

it.each([
  ['person', { user: { id: 'b', tenant_id: 't' } as UserInfo }],
  ['tenant', { user: { id: 'a', tenant_id: 'other' } as UserInfo }],
  ['team', { tenant: { id: 'team' } as TenantInfo }],
  ['session', { user: null }],
])('ends with the %s, also while no page is open', async (_, identity) => {
  const mine = await go('/plain')
  await go('/other')
  const { user, tenant } = useAuthStore.getState()
  useAuthStore.setState(identity)
  useAuthStore.setState({ user, tenant })
  const next = await go('/first')
  expect(next).toEqual({ picture: 'first', replaced: undefined })
  expect(next).not.toBe(mine)
})
