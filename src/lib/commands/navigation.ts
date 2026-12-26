import { navItems } from '@/components/layout/sidebar-config'
import { ROUTES } from '@/constants'
import { DesktopActivity } from '@/stores/ui'

const activityRoutes: ReadonlyArray<
  readonly [DesktopActivity, readonly string[]]
> = [
  [DesktopActivity.WORK, [ROUTES.HOME]],
  [DesktopActivity.DISCOVER, [ROUTES.EXPLORE, ROUTES.SEARCH]],
  [DesktopActivity.KNOWLEDGE, [ROUTES.KNOWLEDGE, ROUTES.MEMORY]],
  [DesktopActivity.BUILD, [ROUTES.AGENTS, ROUTES.STUDIO]],
  [
    DesktopActivity.TOOLS,
    [
      ROUTES.TOOLS,
      ROUTES.MCP_SERVERS,
      ROUTES.CREATIVE,
      ROUTES.IMAGES,
      ROUTES.VIDEOS,
    ],
  ],
]

const isUnder = (pathname: string, route: string) =>
  pathname === route || pathname.startsWith(`${route}/`)

export function getDesktopActivityForPath(
  pathname: string,
): DesktopActivity | undefined {
  return activityRoutes.find(([, routes]) =>
    routes.some((route) => isUnder(pathname, route)),
  )?.[0]
}

/**
 * The page a visit is remembered as in the command palette: a settings page,
 * or the section of the workspace. What was open in it stays out.
 */
export const getDestinationForPath = (pathname: string): string | undefined =>
  pathname.startsWith(`${ROUTES.SETTINGS}/`)
    ? pathname
    : navItems.find((item) => isUnder(pathname, item.href))?.href
