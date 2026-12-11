import type { ComponentType } from 'react'
import type { DataRouter, RouteObject } from 'react-router-dom'
import { routeLoader, type RoutePrefetch } from '@/lib/route-data'

const noop = () => undefined

/**
 * A page the router fetches when its route matches. The import starts with
 * the navigation, beside the route's strings, and the page already on screen
 * stays until everything is ready. `data` names the module holding the
 * page's first requests; its loader is static, so they leave without waiting
 * for the page's code.
 *
 * `lazy` is the function form on purpose. React Router empties the object
 * form (`lazy: { Component, loader }`) as it loads each part, and that object
 * is shared with this table: a later preload, or a second router built from
 * the same table, would find nothing left to call.
 */
export function lazyPage<K extends string>(
  load: () => Promise<Record<K, ComponentType>>,
  name: K,
  data?: () => Promise<RoutePrefetch>,
): Pick<RouteObject, 'lazy' | 'loader'> {
  return {
    lazy: async () => {
      // Asked for ahead of the page: where the connection queues requests
      // (HTTP/1.1 sends six at a time) the module that starts the page's
      // requests is not left waiting behind the page's own files.
      void data?.().catch(noop)
      return { Component: (await load())[name] }
    },
    ...(data ? { loader: routeLoader(data) } : {}),
  }
}

type RenderState = Pick<DataRouter['state'], 'matches' | 'loaderData'>

const hasFallback = ({ route }: RenderState['matches'][number]) =>
  Boolean(route.hydrateFallbackElement || route.HydrateFallback)

/**
 * Whether a first render shows more than nothing: every route above the one
 * holding a fallback has its code and needs no loader. It is the walk React
 * Router makes when it renders before its first navigation has finished: the
 * routes above the fallback render as they are, the fallback stands in for
 * the rest.
 */
function canRenderAboveFallback({ matches, loaderData }: RenderState): boolean {
  for (const match of matches) {
    if (hasFallback(match)) return true
    const { route } = match
    if (route.lazy || (route.loader && !(route.id in loaderData))) return false
  }
  return false
}

/**
 * Settles when the router has something to render. That is the end of its
 * first navigation (the matched routes' code is in and their middleware has
 * run), or earlier where a route holds a fallback: as soon as the routes
 * above it have their code. The workbench frame renders that way while the
 * page's code is still arriving, instead of waiting behind it. Rendering
 * before either would replace the document's placeholder with an empty frame.
 */
export function whenRouterCanRender(
  router: Pick<DataRouter, 'state' | 'subscribe'>,
): Promise<void> {
  if (router.state.initialized) return Promise.resolve()
  return new Promise((resolve) => {
    const unsubscribe = router.subscribe((state) => {
      if (state.initialized) finish()
    })
    function finish() {
      unsubscribe()
      resolve()
    }

    const { matches } = router.state
    const fallback = matches.findIndex(hasFallback)
    if (fallback < 0) return
    const code = matches
      .slice(0, fallback)
      .map(({ route }) =>
        typeof route.lazy === 'function' ? route.lazy() : undefined,
      )
    // A failed load ends the first navigation, which the subscription sees.
    void Promise.all(code).then(() => {
      // React Router records a loaded route in a continuation of its own
      // request for the same code; one task later it has.
      window.setTimeout(() => {
        if (canRenderAboveFallback(router.state)) finish()
      }, 0)
    }, noop)
  })
}

/**
 * Settles when the router has finished its first navigation: the matched
 * routes' code is in and their middleware has run.
 */
export function whenRouterReady(
  router: Pick<DataRouter, 'state' | 'subscribe'>,
): Promise<void> {
  if (router.state.initialized) return Promise.resolve()
  return new Promise((resolve) => {
    const unsubscribe = router.subscribe((state) => {
      if (!state.initialized) return
      unsubscribe()
      resolve()
    })
  })
}
