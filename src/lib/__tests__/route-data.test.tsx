import { QueryClient, queryOptions } from '@tanstack/react-query'
import { createMemoryRouter, type RouteObject } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import {
  preloadRoute,
  prime,
  registerRoutes,
  routeLoader,
  type RoutePrefetch,
} from '../route-data'
import { lazyPage, whenRouterReady } from '../route-loading'

const Page = () => null
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

function pageRoute() {
  const prefetch = vi.fn<RoutePrefetch>()
  const loadPage = vi.fn(async () => ({ Page }))
  const loadData = vi.fn(async () => prefetch)
  const route: RouteObject = {
    path: '/things/:id',
    ...lazyPage(loadPage, 'Page', loadData),
  }
  return { route, prefetch, loadPage, loadData }
}

beforeEach(() => {
  useAuthStore.setState({ isAuthenticated: true })
})

afterEach(() => {
  useAuthStore.setState({ isAuthenticated: false })
  registerRoutes([])
})

it('starts the page requests with the navigation and returns at once', async () => {
  const prefetch = vi.fn<RoutePrefetch>()
  const loader = routeLoader(async () => prefetch)

  const result = loader(
    {
      params: { id: 'a1' },
      request: new Request('http://localhost/things/a1?tab=logs'),
    } as unknown as Parameters<typeof loader>[0],
    undefined,
  )

  // Nothing to wait for: pages read the data through their query hooks.
  expect(result).toBeNull()
  await settle()
  expect(prefetch).toHaveBeenCalledOnce()
  const context = prefetch.mock.calls[0][0]
  expect(context.params).toEqual({ id: 'a1' })
  expect(context.url.searchParams.get('tab')).toBe('logs')
  expect(context.queryClient).toBeInstanceOf(QueryClient)
})

it('sends no data request for a signed-out visitor', async () => {
  useAuthStore.setState({ isAuthenticated: false })
  const loadData = vi.fn(async () => vi.fn<RoutePrefetch>())
  const loader = routeLoader(loadData)

  loader(
    {
      params: {},
      request: new Request('http://localhost/home'),
    } as unknown as Parameters<typeof loader>[0],
    undefined,
  )
  await settle()

  expect(loadData).not.toHaveBeenCalled()
})

it('never fails a navigation over a prefetch that throws', async () => {
  const loader = routeLoader(async () => () => {
    throw new Error('prefetch failed')
  })

  expect(() =>
    loader(
      {
        params: {},
        request: new Request('http://localhost/home'),
      } as unknown as Parameters<typeof loader>[0],
      undefined,
    ),
  ).not.toThrow()
  await settle()
})

it('prime starts a query once and leaves a failure to the page', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const queryFn = vi.fn(async () => 'value')

  const options = queryOptions({
    queryKey: ['thing'],
    queryFn,
    staleTime: 60_000,
  })

  prime(client, options)
  prime(client, options)
  await settle()

  expect(queryFn).toHaveBeenCalledOnce()
  expect(client.getQueryData(['thing'])).toBe('value')

  // A rejected request stays in the cache for the hook to report.
  prime(client, {
    queryKey: ['broken'],
    queryFn: async () => {
      throw new Error('offline')
    },
  })
  await settle()
  expect(client.getQueryState(['broken'])?.status).toBe('error')
})

it('warms code and the data module for a link, and requests only on intent', async () => {
  const { route, prefetch, loadPage, loadData } = pageRoute()
  registerRoutes([route])

  preloadRoute('/things/a1')
  await settle()
  expect(loadPage).toHaveBeenCalledOnce()
  // Asked for ahead of the page and again for the warm-up itself; a real
  // `import()` answers the repeat from its cache.
  expect(loadData).toHaveBeenCalled()
  // A speculative warm-up fetches code, never data.
  expect(prefetch).not.toHaveBeenCalled()

  preloadRoute('/things/a1?tab=logs', { data: true })
  await settle()
  expect(prefetch).toHaveBeenCalledOnce()
  expect(prefetch.mock.calls[0][0].params).toEqual({ id: 'a1' })
})

it('ignores addresses outside the app and addresses no route matches', async () => {
  const { route, loadPage } = pageRoute()
  registerRoutes([route])

  preloadRoute('https://example.com/things/a1', { data: true })
  preloadRoute('/elsewhere', { data: true })
  await settle()

  expect(loadPage).not.toHaveBeenCalled()
})

it('still starts the requests for a route the router has already loaded', async () => {
  // React Router clears the parts of an object-form `lazy` as it loads them,
  // on the object shared with the route table; `lazyPage` must survive that.
  const { route, prefetch } = pageRoute()
  registerRoutes([route])
  const router = createMemoryRouter([route], {
    initialEntries: ['/things/a1'],
  })
  await whenRouterReady(router)
  await settle()
  expect(prefetch).toHaveBeenCalledOnce()

  preloadRoute('/things/b2', { data: true })
  await settle()

  expect(prefetch).toHaveBeenCalledTimes(2)
  expect(prefetch.mock.calls[1][0].params).toEqual({ id: 'b2' })

  // A second router over the same table still finds the page.
  const second = createMemoryRouter([route], {
    initialEntries: ['/things/c3'],
  })
  await whenRouterReady(second)
  expect(second.state.matches.at(-1)?.route.element).toEqual(<Page />)
  router.dispose()
  second.dispose()
})
