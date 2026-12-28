import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, Outlet, type RouteObject } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import {
  registerRoutes,
  requestRouteData,
  routeLoader,
  type RoutePrefetch,
} from '../route-data'
import { lazyPage, whenRouterCanRender } from '../route-loading'

const Frame = () => (
  <div id="frame">
    <Outlet />
  </div>
)
const Page = () => <p id="page">page</p>
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  return { promise, resolve, reject }
}

/** A frame, the route that stands in for its pages, and one page. */
function workbench({ frameData = false } = {}) {
  const frame = deferred<{ Frame: typeof Frame }>()
  const page = deferred<{ Page: typeof Page }>()
  const data = async () => vi.fn<RoutePrefetch>()
  const routes: RouteObject[] = [
    {
      path: '/',
      ...lazyPage(() => frame.promise, 'Frame', frameData ? data : undefined),
      children: [
        {
          hydrateFallbackElement: <p id="pending">pending</p>,
          loader: routeLoader(data),
          children: [
            { path: 'things', ...lazyPage(() => page.promise, 'Page') },
          ],
        },
      ],
    },
  ]
  const router = createMemoryRouter(routes, { initialEntries: ['/things'] })
  let ready = false
  void whenRouterCanRender(router).then(() => {
    ready = true
  })
  return { router, frame, page, isReady: () => ready }
}

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  useAuthStore.setState({ isAuthenticated: true })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  useAuthStore.setState({ isAuthenticated: false })
  registerRoutes([])
  vi.unstubAllGlobals()
})

it('renders the frame as soon as its code is in, and keeps it when the page arrives', async () => {
  const { router, frame, page, isReady } = workbench()
  await settle()
  expect(isReady()).toBe(false)

  frame.resolve({ Frame })
  await settle()
  await settle()
  // The page's code is still on its way.
  expect(isReady()).toBe(true)
  expect(router.state.initialized).toBe(false)

  await act(async () => root.render(<RouterProvider router={router} />))
  const shell = host.querySelector('#frame')
  expect(shell).not.toBeNull()
  expect(shell?.querySelector('#pending')).not.toBeNull()

  await act(async () => {
    page.resolve({ Page })
    await settle()
  })
  expect(router.state.initialized).toBe(true)
  expect(shell?.querySelector('#page')).not.toBeNull()
  expect(host.querySelector('#pending')).toBeNull()
  // The same frame, not one built again around the page.
  expect(host.querySelector('#frame')).toBe(shell)
  router.dispose()
})

it('waits for the whole page where nothing can stand in for it', async () => {
  const page = deferred<{ Page: typeof Page }>()
  const router = createMemoryRouter(
    [{ path: '/sign-in', ...lazyPage(() => page.promise, 'Page') }],
    { initialEntries: ['/sign-in'] },
  )
  let ready = false
  void whenRouterCanRender(router).then(() => {
    ready = true
  })
  await settle()
  await settle()
  expect(ready).toBe(false)

  page.resolve({ Page })
  await settle()
  await settle()
  expect(ready).toBe(true)
  expect(router.state.initialized).toBe(true)
  router.dispose()
})

it('does not render a frame that still waits for its loader', async () => {
  const { router, frame, page, isReady } = workbench({ frameData: true })

  frame.resolve({ Frame })
  await settle()
  await settle()
  // React Router would render nothing above a route without loader data.
  expect(isReady()).toBe(false)

  page.resolve({ Page })
  await settle()
  await settle()
  expect(isReady()).toBe(true)
  expect(router.state.initialized).toBe(true)
  router.dispose()
})

it('waits for the first navigation to end when the frame cannot load', async () => {
  const { router, frame, page, isReady } = workbench()

  frame.reject(new Error('offline'))
  await settle()
  await settle()
  expect(isReady()).toBe(false)

  page.resolve({ Page })
  await settle()
  await settle()
  // The router reports the failure; the route error page renders it.
  expect(isReady()).toBe(true)
  expect(router.state.errors).not.toBeNull()
  router.dispose()
})

it('settles at once for a router that has finished its first navigation', async () => {
  const router = createMemoryRouter([{ path: '/', element: <Page /> }])

  await expect(whenRouterCanRender(router)).resolves.toBeUndefined()
  router.dispose()
})

it('asks for the module behind a page ahead of the page, and survives its failure', async () => {
  const order: string[] = []
  const route = lazyPage(
    async () => {
      order.push('page')
      return { Page }
    },
    'Page',
    async () => {
      order.push('data')
      throw new Error('offline')
    },
  )

  const loaded = await (route.lazy as () => Promise<unknown>)()

  expect(order).toEqual(['data', 'page'])
  expect(loaded).toEqual({ Component: Page })
})

it('asks for the modules behind an address without starting their requests', async () => {
  const prefetch = vi.fn<RoutePrefetch>()
  const loadData = vi.fn(async () => prefetch)
  const loadPage = vi.fn(async () => ({ Page }))
  registerRoutes([
    { path: '/things/:id', ...lazyPage(loadPage, 'Page', loadData) },
  ])

  requestRouteData('/things/a1')
  await settle()

  expect(loadData).toHaveBeenCalledOnce()
  // The router asks for the code, and the loader starts the requests.
  expect(loadPage).not.toHaveBeenCalled()
  expect(prefetch).not.toHaveBeenCalled()

  requestRouteData('/nowhere')
  useAuthStore.setState({ isAuthenticated: false })
  requestRouteData('/things/a1')
  await settle()
  expect(loadData).toHaveBeenCalledOnce()
})
