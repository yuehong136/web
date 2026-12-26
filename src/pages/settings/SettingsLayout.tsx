import * as React from 'react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useUIStore } from '@/stores'
import { SidebarUtilities } from '@/components/layout/sidebar-utilities'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { ConsolePageTemplate } from '@/components/page-templates'
import { ContextRail, type ContextRailGroup } from '@/components/patterns'
import { ROUTES } from '@/constants'
import { useRegisterSecondaryNavigation } from '@/components/layout/workbench-navigation'
import { usePendingTeamInvitations } from '@/hooks/use-pending-team-invitations'
import { useTeamStore } from '@/stores/team'
import { SettingsMenuFilter } from './settings-menu-filter'
import { SETTINGS_GROUPS, settingsPages } from './settings-registry'
import { MCP_PATH } from './settings-routes'

export const SettingsIndexRedirect = () => {
  const { state } = useLocation()
  return <Navigate to={ROUTES.SETTINGS_PROFILE} state={state} replace />
}

export const SettingsLayout: React.FC = () => {
  const { t } = useTranslation()
  const { pendingCount } = usePendingTeamInvitations()
  const setActiveTab = useTeamStore((state) => state.setActiveTab)
  const location = useLocation()
  const [returnTo] = React.useState(() => {
    const origin = location.state?.returnTo
    return typeof origin === 'string' &&
      origin.startsWith('/') &&
      !origin.startsWith('//') &&
      !origin.startsWith('/settings')
      ? origin
      : '/home'
  })
  const railCollapsed = useUIStore((state) => state.contextSidebarCollapsed)
  const setRailCollapsed = useUIStore(
    (state) => state.setContextSidebarCollapsed,
  )

  const settingsGroups = React.useMemo<ContextRailGroup[]>(
    () =>
      SETTINGS_GROUPS.map((group) => ({
        label: t(`settings.groups.${group}`),
        items: settingsPages
          .filter((page) => page.group === group)
          .map((page) => ({
            title: t(`layout.pageTitles.${page.title}`),
            href: page.path,
            icon: page.icon,
            keywords: page.keywords,
            matcher: (pathname) => pathname.startsWith(page.path),
            ...(page.title === 'team' && {
              badge: pendingCount,
              badgeLabel: t('layout.invitations.pending', {
                count: pendingCount,
              }),
              onSelect:
                pendingCount > 0
                  ? () => setActiveTab('joined-teams')
                  : undefined,
            }),
          })),
      })),
    [t, pendingCount, setActiveTab],
  )

  const pathname = location.pathname.replace(/\/+$/, '') || '/'
  // `/settings` itself is on its way to the first page.
  const current =
    settingsPages.find((page) => pathname.startsWith(page.path)) ??
    settingsPages[0]
  const pageTitle = t(`layout.pageTitles.${current.title}`)
  const isDatasourceDetail = pathname === '/settings/datasource-detail'
  const currentTitle = isDatasourceDetail
    ? t('datasource.configuration')
    : pageTitle
  const parentHref = isDatasourceDetail ? current.path : undefined
  // Data source details name the entity in their own h1, and the MCP page's
  // collection title bar is its h1; every other page's h1 is this crumb.
  const CurrentTitle =
    isDatasourceDetail || pathname === MCP_PATH ? 'span' : 'h1'
  const breadcrumb = React.useMemo(
    () => (
      <Breadcrumb>
        <BreadcrumbList className="flex-nowrap gap-space-xs">
          <BreadcrumbItem className="shrink-0">
            <BreadcrumbLink asChild>
              <Link to="/settings/profile">{t('settings.title')}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          {parentHref && (
            <>
              <BreadcrumbItem className="shrink-0">
                <BreadcrumbLink asChild>
                  <Link to={parentHref}>{pageTitle}</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
            </>
          )}
          <BreadcrumbItem className="min-w-0">
            <CurrentTitle className="min-w-0 truncate text-sm font-medium">
              <BreadcrumbPage className="font-medium">
                {currentTitle}
              </BreadcrumbPage>
            </CurrentTitle>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    ),
    [CurrentTitle, currentTitle, parentHref, pageTitle, t],
  )

  const navigationManaged = useRegisterSecondaryNavigation(
    React.useMemo(
      () => ({
        section: 'settings' as const,
        title: t('settings.title'),
        groups: settingsGroups,
        filter: SettingsMenuFilter,
        header: breadcrumb,
        backLink: {
          href: returnTo,
          label: t('layout.sidebar.backToWorkspace'),
        },
      }),
      [settingsGroups, breadcrumb, returnTo, t],
    ),
  )

  return (
    <ConsolePageTemplate
      rail={
        navigationManaged ? undefined : (
          <ContextRail
            title={t('settings.title')}
            navAriaLabel={t('settings.title')}
            groups={settingsGroups}
            filter={SettingsMenuFilter}
            currentPath={pathname}
            collapsed={railCollapsed}
            onCollapsedChange={setRailCollapsed}
            labels={{
              expand: t('layout.sidebar.expandPageNavigation'),
              collapse: t('layout.sidebar.collapsePageNavigation'),
              open: t('layout.sidebar.openPageNavigation'),
              close: t('layout.sidebar.closePageNavigation'),
            }}
            backLink={{
              href: returnTo,
              label: t('layout.sidebar.backToWorkspace'),
            }}
            footer={(collapsed) => <SidebarUtilities collapsed={collapsed} />}
          />
        )
      }
      header={
        !navigationManaged && (
          <div className="flex h-12 shrink-0 items-center border-b border-line-subtle px-space-lg">
            {breadcrumb}
          </div>
        )
      }
    >
      <div className="h-full bg-surface">
        <Outlet />
      </div>
    </ConsolePageTemplate>
  )
}
