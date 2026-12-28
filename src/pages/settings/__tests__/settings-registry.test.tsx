import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { createMemoryRouter, Outlet, type RouteObject } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { expect, it, vi } from 'vitest'
import type { RouteMeta } from '@/components/layout/route-meta'
import { handleCaughtApplicationError } from '@/components/ui/error-boundary'
import { loadLocaleNamespace } from '@/locales/locale-registry'
import { SETTINGS_GROUPS, settingsPages } from '../settings-registry'
import { settingsRoutes } from '../settings-route-table'

const layout = settingsRoutes()
const boundary = layout.children![0]
const withPaths = (routes: RouteObject[], parent: string): RouteObject[] =>
  routes.flatMap((route) => {
    const path = route.path?.startsWith('/')
      ? route.path
      : [parent, route.path].filter(Boolean).join('/')
    return route.children
      ? withPaths(route.children, path)
      : [{ ...route, path } as RouteObject]
  })
const pages = withPaths(boundary.children!, '/settings')

it('names every page of the menu once, as its route does', async () => {
  const paths = settingsPages.map(({ path }) => path)
  expect(new Set(paths).size).toBe(paths.length)
  for (const page of settingsPages) {
    const route = pages.find(({ path }) => path === page.path)
    expect(route?.lazy, page.path).toBeTruthy()
    expect((route!.handle as RouteMeta).title, page.path).toBe(page.title)
    expect(SETTINGS_GROUPS).toContain(page.group)
    // Found by both languages, whichever the interface speaks.
    expect(page.keywords, page.path).toMatch(/[\u4e00-\u9fff]/)
    expect(page.keywords, page.path).toMatch(/[a-z]/)
  }
})

it('leaves no page with a title of its own out of the menu', () => {
  const listed = new Set<string>(settingsPages.map(({ title }) => title))
  const titled = pages.flatMap(({ handle }) => {
    const title = (handle as RouteMeta | undefined)?.title
    return title ? [title] : []
  })
  // The detail of a data source belongs to the data sources page.
  expect(titled.filter((title) => !listed.has(title))).toEqual([
    'datasourceDetail',
  ])
})

it('says the same in the menu and the browser tab in both languages', async () => {
  for (const locale of ['zh-CN', 'en-US'] as const) {
    const { layout: strings } = (await loadLocaleNamespace(
      locale,
      'layout',
    )) as { layout: { pageTitles: Record<string, string> } }
    for (const { title } of settingsPages)
      expect(strings.pageTitles[title], `${locale} ${title}`).toBeTruthy()
  }
})

it('keeps the menu beside a page that fails, with one way on and one way out', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const Broken = () => {
    throw new Error('secret-settings-detail')
  }
  const route = (path: string, element: RouteObject['element']) => ({
    path,
    element,
  })
  const router = createMemoryRouter(
    [
      {
        path: '/settings',
        element: (
          <>
            <nav>Settings menu</nav>
            <h1>System status</h1>
            <Outlet />
          </>
        ),
        children: [
          {
            errorElement: boundary.errorElement,
            children: [
              route('system', <Broken />),
              route('team', <p>Team page</p>),
            ],
          },
        ],
      },
    ],
    { initialEntries: ['/settings/system'] },
  )
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host, { onCaughtError: handleCaughtApplicationError })
  await act(async () =>
    root.render(
      <RouterProvider router={router} onError={handleCaughtApplicationError} />,
    ),
  )
  expect(host.querySelector('nav')?.textContent).toBe('Settings menu')
  expect(host.textContent).not.toContain('secret-settings-detail')
  // The layout still names the page, so the failure is a heading below it.
  expect(host.querySelectorAll('h1')).toHaveLength(1)
  expect(host.querySelector('h2')).not.toBeNull()
  const actions = [
    ...host.querySelectorAll<HTMLElement>('[data-route-recovery-action]'),
  ].map(({ dataset, className }) => [
    dataset.routeRecoveryAction,
    className.includes(' bg-action-bg '),
  ])
  expect(actions).toEqual([
    ['retry', true],
    ['home', false],
  ])

  await act(async () => router.navigate('/settings/team'))
  expect(host.textContent).toContain('Team page')
  await act(async () => root.unmount())
  router.dispose()
  host.remove()
  vi.restoreAllMocks()
})
