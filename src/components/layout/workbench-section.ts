import { ROUTES } from '@/constants'

// The document title needs the section on every page, sign-in included. Keep
// this module free of components, or the entry loads the signed-in sidebar.
export type WorkbenchSection =
  'home' | 'explore' | 'knowledge' | 'agents' | 'tools' | 'settings'

export const isCreativePath = (pathname: string) =>
  pathname === ROUTES.CREATIVE || pathname.startsWith(ROUTES.CREATIVE + '/')

export const getWorkbenchSection = (pathname: string): WorkbenchSection => {
  if (pathname === '/settings' || pathname.startsWith('/settings/'))
    return 'settings'
  if (
    pathname.startsWith('/knowledge') ||
    pathname.startsWith('/memory') ||
    pathname.startsWith('/skills')
  )
    return 'knowledge'
  if (
    pathname.startsWith('/agents') ||
    pathname.startsWith('/agent') ||
    pathname.startsWith('/studio')
  )
    return 'agents'
  if (pathname.startsWith('/explore') || pathname.startsWith('/search'))
    return 'explore'
  if (
    isCreativePath(pathname) ||
    pathname === ROUTES.IMAGES ||
    pathname === ROUTES.VIDEOS ||
    pathname.startsWith('/tools') ||
    pathname.startsWith('/mcp')
  )
    return 'tools'
  return 'home'
}
