import {
  matchRoutes,
  type LoaderFunction,
  type MiddlewareFunction,
  type Params,
  type RouteObject,
} from 'react-router-dom'
import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { ensureRouteNamespaces } from '@/locales/i18n'
import { queryClient } from '@/lib/query-client'
import { useAuthStore } from '@/stores/auth'

export interface RoutePrefetchContext {
  params: Params
  url: URL
  queryClient: QueryClient
}

/** Starts a page's first requests. It must not wait for them. */
export type RoutePrefetch = (context: RoutePrefetchContext) => void

/** What a `queryOptions(...)` factory returns, whatever its data type. */
interface PrimedQuery {
  queryKey: QueryKey
  queryFn?: unknown
  staleTime?: unknown
}

const noop = () => undefined
const dataByLoader = new WeakMap<LoaderFunction, () => Promise<RoutePrefetch>>()

function startRouteData(
  load: () => Promise<RoutePrefetch>,
  params: Params,
  url: URL,
): void {
  // A signed-out visitor is on the way to the sign-in page: no data requests.
  if (!useAuthStore.getState().isAuthenticated) return
  void load()
    .then((prefetch) => prefetch({ params, url, queryClient }))
    // The page's own hooks report what fails; a prefetch never blocks a page.
    .catch(noop)
}

/**
 * Starts a query the page is about to read, with the options its hook uses,
 * so both share one request. The hook shows a failure; nothing is thrown here.
 */
export function prime(client: QueryClient, options: PrimedQuery): void {
  void client.query(options as Parameters<QueryClient['query']>[0]).catch(noop)
}

/**
 * A route loader that starts the page's requests when the navigation begins,
 * while the page's code and strings are still on their way, and returns at
 * once: pages read the data through their query hooks, not `useLoaderData`.
 * `load` fetches the module holding those requests.
 */
export function routeLoader(
  load: () => Promise<RoutePrefetch>,
): LoaderFunction {
  const loader: LoaderFunction = ({ params, request }) => {
    startRouteData(load, params, new URL(request.url))
    return null
  }
  dataByLoader.set(loader, load)
  return loader
}

/**
 * Loads the strings of the page being opened beside its code and data. A
 * failure is left to the locale boundary under the shell, which offers a
 * retry in place.
 */
export const localeMiddleware: MiddlewareFunction = async (
  { request },
  next,
) => {
  const strings = ensureRouteNamespaces(new URL(request.url).pathname).catch(
    noop,
  )
  const result = await next()
  await strings
  return result
}

let registeredRoutes: RouteObject[] = []

/** The router hands over its table so links can warm a route up by address. */
export function registerRoutes(routes: RouteObject[]): void {
  registeredRoutes = routes
}

/** The module holding a route's first requests, when it has one. */
const routeData = ({ loader }: RouteObject) =>
  typeof loader === 'function' ? dataByLoader.get(loader) : undefined

/**
 * Asks for the modules that start an address's first requests, without
 * starting them: the routes' loaders do that. Called before the router asks
 * for the address's code, it puts those modules first in line where the
 * connection queues requests (HTTP/1.1 sends six at a time), so the requests
 * leave while the code is still arriving.
 */
export function requestRouteData(pathname: string): void {
  if (!useAuthStore.getState().isAuthenticated) return
  for (const { route } of matchRoutes(registeredRoutes, pathname) ?? []) {
    void routeData(route)?.().catch(noop)
  }
}

export interface PreloadRouteOptions {
  /** Also start the page's requests. Off for speculative warm-ups. */
  data?: boolean
}

/**
 * Warms up the route an address leads to: its code and strings, and with
 * `data` its first requests. Safe to call repeatedly; every part is cached.
 * The promise settles once the code and strings have arrived (it never
 * rejects), so warm-ups can be done one after another.
 */
export function preloadRoute(
  to: string,
  { data = false }: PreloadRouteOptions = {},
): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  let url: URL
  try {
    url = new URL(to, window.location.href)
  } catch {
    return Promise.resolve()
  }
  if (url.origin !== window.location.origin) return Promise.resolve()
  const matches = matchRoutes(registeredRoutes, url.pathname)
  if (!matches) return Promise.resolve()
  const parts: Promise<unknown>[] = [ensureRouteNamespaces(url.pathname)]
  for (const { route, params } of matches) {
    if (typeof route.lazy === 'function') parts.push(route.lazy())
    const load = routeData(route)
    if (!load) continue
    if (data) startRouteData(load, params, url)
    else parts.push(load())
  }
  return Promise.allSettled(parts).then(noop)
}
