import * as React from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useUIStore } from '@/stores'
import { SidebarUtilities } from '@/components/layout/sidebar-utilities'
import { ConsolePageTemplate } from '@/components/page-templates'
import { ContextRail, type ContextRailGroup } from '@/components/patterns'
import { PageTitleBar } from '@/components/patterns/page-title-bar'
import { ROUTES } from '@/constants'
import { useRegisterSecondaryNavigation } from '@/components/layout/workbench-navigation'
import { usePendingTeamInvitations } from '@/hooks/use-pending-team-invitations'
import { useHomeActivity } from '@/lib/chat-runs/home-activity'
import { useTeamStore } from '@/stores/team'
import { SettingsMenuFilter } from './settings-menu-filter'
import { SETTINGS_GROUPS, settingsPages } from './settings-registry'
import { useSettingsCrumbs } from './use-settings-crumbs'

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
      : useHomeActivity.getState().place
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
  const crumbs = useSettingsCrumbs(
    isDatasourceDetail ? { label: pageTitle, to: current.path } : undefined,
  )
  const title = isDatasourceDetail
    ? t('layout.pageTitles.datasourceDetail')
    : pageTitle
  // A page with its own title (connectors, team, one data source) takes this
  // one's place in the bar, so there is always one h1.
  const header = React.useMemo(
    () => <PageTitleBar title={title} crumbs={crumbs} placement="workbench" />,
    [crumbs, title],
  )

  const navigationManaged = useRegisterSecondaryNavigation(
    React.useMemo(
      () => ({
        section: 'settings' as const,
        title: t('settings.title'),
        groups: settingsGroups,
        filter: SettingsMenuFilter,
        header,
        backLink: {
          href: returnTo,
          label: t('layout.sidebar.backToWorkspace'),
        },
      }),
      [settingsGroups, header, returnTo, t],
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
            {header}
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
