import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { expect, it, vi } from 'vitest'
import {
  APPEARANCE_STORAGE_KEY,
  DEFAULT_APPEARANCE,
  setAppearance,
} from '@/themes/appearance'
import AgentEmbedPage from '..'

vi.mock('../embed-authorised', () => ({ EmbedAuthorised: () => <p>Canvas</p> }))
vi.mock('../apiclient-embed-patch', () => ({
  installApiClientPatch: () => undefined,
  setEmbedJwt: () => undefined,
  clearEmbedJwt: () => undefined,
}))
vi.mock('@/locales/use-route-locale', () => ({
  useRouteLocale: () => undefined,
}))

it('scopes host and query themes to the current view without resetting the canvas or writing user appearance', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { matches: false }),
  )
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    cb(0)
    return 1
  })
  vi.spyOn(window, 'postMessage').mockImplementation(() => undefined)
  const dom = document.createElement('div')
  document.body.append(dom)
  const root = createRoot(dom)
  const path = '/agent/same/embed?parent_origin=https://host.example'
  const router = createMemoryRouter(
    [
      { path: '/agent/:id/embed', element: <AgentEmbedPage /> },
      { path: '/away', element: <p>Away</p> },
    ],
    { initialEntries: [path + '&theme=dark'] },
  )
  const mode = () =>
    dom.querySelector('[data-theme]')?.getAttribute('data-theme')
  const preference = () => localStorage.getItem(APPEARANCE_STORAGE_KEY)
  const send = async (
    data: Record<string, string>,
    origin = 'https://host.example',
  ) => {
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', { origin, data: { v: 1, ...data } }),
      )
    })
  }
  const go = async (url: string) =>
    act(async () => {
      await router.navigate(url)
    })
  try {
    setAppearance({ ...DEFAULT_APPEARANCE, mode: 'light' })
    const light = preference()
    await act(async () => root.render(<RouterProvider router={router} />))
    expect(mode()).toBe('dark')
    await send({ type: 'embed-init', jwt: 'fixture', theme: 'light' })
    expect(dom.textContent).toContain('Canvas')
    expect(mode()).toBe('light')
    await send(
      { type: 'set-theme', theme: 'dark' },
      'https://elsewhere.example',
    )
    expect(mode()).toBe('light')
    await send({ type: 'set-theme', theme: 'dark' })
    expect(mode()).toBe('dark')
    await go(path + '&theme=light')
    expect(mode()).toBe('light')
    await go(path + '&theme=dark')
    expect(mode()).toBe('dark')
    await send({ type: 'set-theme', theme: 'light' })
    await go(path + '&theme=invalid')
    expect(mode()).toBe('light')
    await go(path + '&theme=dark')
    expect(mode()).toBe('dark')
    await go(path)
    expect(mode()).toBe('light')
    expect(preference()).toBe(light)
    expect(dom.textContent).toContain('Canvas')
    await act(async () =>
      setAppearance({ ...DEFAULT_APPEARANCE, mode: 'dark' }),
    )
    expect(mode()).toBe('dark')
    const dark = preference()
    expect(dark).not.toBe(light)
    await go(path + '&theme=light')
    expect(mode()).toBe('light')
    await go('/away')
    expect(mode()).toBeUndefined()
    expect(preference()).toBe(dark)
    expect(document.documentElement.dataset.theme).toBe('dark')
  } finally {
    act(() => root.unmount())
    router.dispose()
    dom.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    localStorage.clear()
  }
})
