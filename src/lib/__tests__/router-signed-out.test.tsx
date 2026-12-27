import { afterEach, expect, it, vi } from 'vitest'
import { getSafeLoginRedirect } from '@/pages/auth/login-redirect'

// The pages themselves are not under test; their real modules are large.
vi.mock('@/pages/auth/LoginPage', () => ({ LoginPage: () => null }))
vi.mock('@/components/layout/Layout', () => ({ Layout: () => null }))
vi.mock('@/pages/home', () => ({ HomePage: () => null }))

async function openAt(address: string, signedIn: boolean) {
  window.history.replaceState(null, '', address)
  vi.resetModules()
  const { useAuthStore } = await import('@/stores/auth')
  useAuthStore.setState({ isAuthenticated: signedIn })
  const { getAppRouter } = await import('../router')
  const router = getAppRouter()
  const { pathname, search, state } = router.state.location
  router.dispose()
  return { address: `${pathname}${search}`, state }
}

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

it('starts a signed-out visit to a workbench address at the sign-in page and keeps the address', async () => {
  const opened = await openAt('/knowledge/kb-1/documents?page=2#top', false)

  // The router never matches the workbench, so none of its code is fetched.
  expect(opened.address).toBe('/auth/login')
  // The sign-in page returns here, as it does after an `AuthGuard` redirect.
  expect(opened.state).toEqual({ from: '/knowledge/kb-1/documents?page=2#top' })
})

it('treats the root and unknown addresses as the workbench too', async () => {
  expect((await openAt('/', false)).address).toBe('/auth/login')
  expect(await openAt('/no/such/page', false)).toEqual({
    address: '/auth/login',
    state: { from: '/no/such/page' },
  })
})

it.each(['/home/app-1/one', '/explore/app-1/one'])(
  'leads back to the conversation at %s',
  async (address) => {
    const { state } = await openAt(address, false)
    expect(getSafeLoginRedirect(state.from)).toBe(address)
    expect((await openAt(address, true)).address).toBe(address)
  },
)

it('keeps the session-expired notice', async () => {
  const opened = await openAt('/home?expired=true', false)

  expect(opened.address).toBe('/auth/login?expired=true')
})

it('leaves pages outside the workbench where they are', async () => {
  for (const address of ['/auth/login', '/auth/login?expired=true'])
    expect(await openAt(address, false)).toEqual({ address, state: null })
})

it('leaves a signed-in visit alone', async () => {
  expect(await openAt('/knowledge?view=list', true)).toEqual({
    address: '/knowledge?view=list',
    state: null,
  })
})
