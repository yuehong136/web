import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, expect, it, vi } from 'vitest'
import { ROUTES } from '@/constants'
import { useVersionGuard } from '@/pages/images/use-version-guard'

afterEach(() => vi.unstubAllGlobals())

async function mount(changed: boolean) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const root = createRoot(document.createElement('div'))
  let leave!: ReturnType<typeof useVersionGuard>
  function Studio() {
    leave = useVersionGuard(changed)
    return null
  }
  const router = createMemoryRouter(
    [
      { path: ROUTES.IMAGES, element: <Studio /> },
      { path: ROUTES.VIDEOS, element: <div /> },
      { path: ROUTES.LOGIN, element: <div /> },
    ],
    { initialEntries: [ROUTES.VIDEOS, ROUTES.IMAGES] },
  )
  await act(async () => root.render(<RouterProvider router={router} />))
  return {
    router,
    guard: () => leave,
    unmount() {
      act(() => root.unmount())
      router.dispose()
    },
  }
}

const canUnload = () =>
  window.dispatchEvent(new Event('beforeunload', { cancelable: true }))

it('protects navigation through browser history and resumes only the requested transition', async () => {
  const { router, guard, unmount } = await mount(true)
  try {
    expect(canUnload()).toBe(false)
    await act(() => router.navigate(-1))
    expect(guard().open).toBe(true)
    expect(router.state.location.pathname).toBe(ROUTES.IMAGES)
    act(() => guard().cancel())
    expect(guard().open).toBe(false)
    expect(router.state.location.pathname).toBe(ROUTES.IMAGES)
    await act(() => router.navigate(-1))
    await act(async () => guard().confirm())
    expect(router.state.location.pathname).toBe(ROUTES.VIDEOS)
    expect(canUnload()).toBe(true)
  } finally {
    unmount()
  }
})

it('protects uncommitted caption changes even on a clean layout, then clears the guard', async () => {
  const { router, guard, unmount } = await mount(false)
  try {
    const close = vi.fn()
    expect(canUnload()).toBe(true)
    act(() => guard().setTextChanged(true))
    expect(canUnload()).toBe(false)
    act(() => guard().request(close))
    act(() => guard().cancel())
    expect(close).not.toHaveBeenCalled()
    await act(() => router.navigate(ROUTES.VIDEOS))
    expect(guard().open).toBe(true)
    act(() => guard().cancel())
    act(() => guard().request(close))
    act(() => guard().confirm())
    expect(close).toHaveBeenCalledOnce()
    act(() => guard().setTextChanged(false))
    expect(canUnload()).toBe(true)
    await act(() => router.navigate(ROUTES.VIDEOS))
    expect(router.state.location.pathname).toBe(ROUTES.VIDEOS)
  } finally {
    unmount()
  }
})

it('never blocks a return to sign-in', async () => {
  const { router, unmount } = await mount(true)
  try {
    await act(() => router.navigate(ROUTES.LOGIN))
    expect(router.state.location.pathname).toBe(ROUTES.LOGIN)
  } finally {
    unmount()
  }
})
