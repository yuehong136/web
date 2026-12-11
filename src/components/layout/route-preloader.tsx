import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { whenIdle, whenSettled } from '@/lib/idle'
import { preloadRoute } from '@/lib/route-data'

/** Hover or focus must last this long to count as intent (React Router's own
 * `prefetch="intent"` waits the same 100 ms). */
const INTENT_DELAY_MS = 100
/** A link warmed this recently is not warmed again. */
const WARM_FOR_MS = 30_000
/**
 * The links whose code is fetched when the page is idle: the product's main
 * sections. Tabs and lists inside a section can lead to heavy pages (a graph,
 * an editor), so those wait for the visitor to point at them.
 */
const IDLE_LINKS = '[data-primary-navigation] a[href]'
const IDLE_LINK_LIMIT = 12

interface NetworkInformation {
  saveData?: boolean
  effectiveType?: string
}

/** Data saver on, or a 2G-class connection: fetch nothing speculatively. */
function prefersLessData(): boolean {
  const connection = (
    navigator as Navigator & { connection?: NetworkInformation }
  ).connection
  return (
    connection?.saveData === true ||
    /(^|-)2g$/.test(connection?.effectiveType ?? '')
  )
}

function linkOf(target: EventTarget | null): HTMLAnchorElement | null {
  const anchor =
    target instanceof Element
      ? target.closest<HTMLAnchorElement>('a[href]')
      : null
  if (!anchor || anchor.origin !== window.location.origin) return null
  if (anchor.hasAttribute('download')) return null
  if (anchor.target && anchor.target !== '_self') return null
  return anchor
}

/**
 * Warms routes up before the click, for every in-app link on the page:
 *
 * - pointing at or focusing a link for a moment (or touching it) fetches the
 *   target's code and strings and starts its first requests;
 * - once the page has finished loading and is idle, the sections in the
 *   primary navigation get their code and strings one after another, so a
 *   first visit to a section does not wait for a download.
 *
 * One set of document-level listeners covers links wherever they render, the
 * way instant.page and Astro's `prefetch` do it; the intent delay and the
 * connection check follow React Router's `<Link prefetch>` and quicklink;
 * the idle pass waits for the app to be ready as Nuxt's link prefetching does.
 */
export function RoutePreloader() {
  const { pathname } = useLocation()

  useEffect(() => {
    if (prefersLessData()) return
    const warmed = new Map<string, number>()
    let pending: HTMLAnchorElement | null = null
    let timer: number | undefined

    const warm = (anchor: HTMLAnchorElement) => {
      const now = Date.now()
      if (now - (warmed.get(anchor.href) ?? -WARM_FOR_MS) < WARM_FOR_MS) return
      warmed.set(anchor.href, now)
      preloadRoute(anchor.href, { data: true })
    }
    const cancel = () => {
      window.clearTimeout(timer)
      pending = null
    }
    const intend = (event: Event) => {
      const anchor = linkOf(event.target)
      if (!anchor || anchor === pending) return
      cancel()
      pending = anchor
      timer = window.setTimeout(() => {
        pending = null
        warm(anchor)
      }, INTENT_DELAY_MS)
    }
    const leave = (event: Event) => {
      if (pending && linkOf(event.target) === pending) cancel()
    }
    const touch = (event: Event) => {
      const anchor = linkOf(event.target)
      if (anchor) warm(anchor)
    }

    document.addEventListener('mouseover', intend, { passive: true })
    document.addEventListener('focusin', intend)
    document.addEventListener('mouseout', leave, { passive: true })
    document.addEventListener('focusout', leave)
    document.addEventListener('touchstart', touch, { passive: true })
    return () => {
      cancel()
      document.removeEventListener('mouseover', intend)
      document.removeEventListener('focusin', intend)
      document.removeEventListener('mouseout', leave)
      document.removeEventListener('focusout', leave)
      document.removeEventListener('touchstart', touch)
    }
  }, [])

  useEffect(() => {
    if (prefersLessData()) return
    let stopped = false
    // Not before the page itself has loaded, and then one section at a time:
    // each import runs that section's modules, which is main-thread work.
    let cancel = whenSettled(() => {
      const sections: string[] = []
      const seen = new Set<string>()
      for (const link of document.querySelectorAll(IDLE_LINKS)) {
        const anchor = linkOf(link)
        if (!anchor || seen.has(anchor.pathname)) continue
        seen.add(anchor.pathname)
        sections.push(anchor.href)
        if (sections.length >= IDLE_LINK_LIMIT) break
      }
      const next = () => {
        const href = sections.shift()
        if (href === undefined) return
        void preloadRoute(href).then(() => {
          if (!stopped) cancel = whenIdle(next)
        })
      }
      next()
    })
    return () => {
      stopped = true
      cancel()
    }
  }, [pathname])

  return null
}
