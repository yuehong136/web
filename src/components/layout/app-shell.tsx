import * as React from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Sidebar } from '@/components/layout/Sidebar'
import { MainWorkbench } from '@/components/layout/main-workbench'
import { AppTopBar } from '@/components/layout/app-top-bar'
import {
  WorkbenchNavigationProvider,
  useWorkbenchNavigation,
  useDefaultSecondaryNavigation,
} from '@/components/layout/workbench-navigation'
import { useRouteMeta } from '@/components/layout/route-meta'
import { useWorkbenchViewport } from '@/components/layout/use-workbench-viewport'
import {
  WorkbenchHeaderProvider,
  useWorkbenchHeaderState,
} from '@/components/layout/workbench-header'
import { SecondaryNavigationContent } from '@/components/patterns/secondary-navigation-content'
import { WorkbenchQuickActions } from '@/components/layout/workbench-quick-actions'
import { useUIStore } from '@/stores'

const MobileSidebarSheet = React.lazy(() =>
  import('@/components/layout/mobile-sidebar-sheet').then((m) => ({
    default: m.MobileSidebarSheet,
  })),
)

export const AppShell = ({ children }: React.PropsWithChildren) => (
  <WorkbenchNavigationProvider>
    <WorkbenchFrame>{children}</WorkbenchFrame>
  </WorkbenchNavigationProvider>
)

const WorkbenchFrame = ({ children }: React.PropsWithChildren) => {
  const { t } = useTranslation()
  const collapsed = useUIStore((state) => state.sidebarCollapsed)
  const setCollapsed = useUIStore((state) => state.setSidebarCollapsed)
  const { pathname, key } = useLocation()
  const viewport = useWorkbenchViewport()
  const scope = `${key}:${viewport.desktop}:${viewport.wide}`
  const [mobileNavigation, setMobileNavigation] = React.useState({
    scope,
    open: false,
  })
  if (mobileNavigation.scope !== scope)
    setMobileNavigation({ scope, open: false })
  const mobileOpen = mobileNavigation.scope === scope && mobileNavigation.open
  const setMobileOpen = (open: boolean) => setMobileNavigation({ scope, open })
  const { section } = useRouteMeta()
  const defaults = useDefaultSecondaryNavigation()
  const context = useWorkbenchNavigation()
  const definition =
    context?.definition?.section === section
      ? context.definition
      : defaults[section]
  const navigation = { ...defaults, [section]: definition }
  const panelId = React.useId()
  const mobilePanelId = React.useId()
  const contentId = React.useId()
  const mobileToggle = React.useRef<HTMLButtonElement>(null)
  const secondaryToggle = React.useRef<HTMLButtonElement>(null)
  const navigationReturnFocus = React.useRef<HTMLElement | null>(null)
  const header = useWorkbenchHeaderState()
  const overlayNavigation = !viewport.wide
  // Keep a mounted drawer through breakpoint changes so it can return focus.
  const [loadDrawer, setLoadDrawer] = React.useState(overlayNavigation)
  if ((overlayNavigation || mobileOpen) && !loadDrawer) setLoadDrawer(true)
  const hasSecondaryContent = definition.hasSecondaryContent !== false
  const effectiveCollapsed =
    collapsed || overlayNavigation || !hasSecondaryContent
  return (
    <div
      data-workbench-shell
      data-navigation-mode={
        viewport.wide ? 'docked' : viewport.desktop ? 'overlay' : 'mobile'
      }
      className="relative h-dvh overflow-hidden bg-canvas"
      style={viewport.height > 0 ? { height: viewport.height } : undefined}
    >
      <a
        href={`#${contentId}`}
        onClick={() => document.getElementById(contentId)?.focus()}
        className="sr-only z-50 rounded-radius-md bg-surface p-space-base text-sm text-fg focus:not-sr-only focus:absolute focus:top-space-sm focus:left-space-sm focus:ring-2 focus:ring-line-focus"
      >
        {t('layout.workspace.skipToTask')}
      </a>
      {/* Navigation sits on the shell tone; only the task area is raised. */}
      <div className="flex h-full min-h-0 min-w-0 overflow-hidden">
        {viewport.desktop && (
          <Sidebar
            secondaryCollapsed={effectiveCollapsed}
            section={section}
            navigation={navigation}
          />
        )}
        <div
          id={panelId}
          data-secondary-panel
          data-collapsed={effectiveCollapsed}
          className={
            effectiveCollapsed
              ? 'hidden'
              : 'flex h-full min-h-0 w-[calc(16rem*var(--text-scale,1))] max-w-[28vw] shrink-0 flex-col overflow-hidden bg-canvas'
          }
        >
          {viewport.desktop && !effectiveCollapsed && (
            <SecondaryNavigationContent
              {...definition}
              currentPath={pathname}
              headerDivider={false}
              quickActions={
                <WorkbenchQuickActions
                  newConversation={definition.section === 'home'}
                />
              }
            >
              {definition.content}
            </SecondaryNavigationContent>
          )}
        </div>
        <MainWorkbench
          className="md:my-space-sm md:mr-space-sm md:h-auto md:self-stretch md:rounded-radius-xl md:border md:border-line-subtle md:shadow-elevation-low"
          contentId={contentId}
          contentLabel={t('layout.workspace.mainTask')}
          header={
            <AppTopBar
              showSecondaryToggle={hasSecondaryContent}
              mobileToggleRef={mobileToggle}
              secondaryToggleRef={secondaryToggle}
              onOpenSidebar={() => {
                navigationReturnFocus.current = mobileToggle.current
                setMobileOpen(true)
              }}
              navigationOpen={mobileOpen}
              mobilePanelId={mobilePanelId}
              secondaryCollapsed={overlayNavigation ? !mobileOpen : collapsed}
              secondaryAsDialog={overlayNavigation}
              onToggleSecondary={() => {
                if (overlayNavigation) {
                  navigationReturnFocus.current = secondaryToggle.current
                  setMobileOpen(true)
                } else setCollapsed(!collapsed)
              }}
              secondaryPanelId={overlayNavigation ? mobilePanelId : panelId}
              sectionLabel={definition.title}
              titleRef={header.titleRef}
              actionsRef={header.actionsRef}
              titleClaimed={header.titleClaimed}
              actionsClaimed={header.actionsClaimed}
            >
              {definition.header}
            </AppTopBar>
          }
        >
          <WorkbenchHeaderProvider value={header.value}>
            {children}
          </WorkbenchHeaderProvider>
        </MainWorkbench>
      </div>
      {loadDrawer && (
        <React.Suspense
          fallback={
            mobileOpen ? (
              <output className="sr-only">{t('common.loading')}</output>
            ) : null
          }
        >
          <MobileSidebarSheet
            id={mobilePanelId}
            viewportHeight={viewport.height}
            returnFocusRef={navigationReturnFocus}
            fallbackFocusRef={viewport.desktop ? secondaryToggle : mobileToggle}
            open={mobileOpen}
            onOpenChange={setMobileOpen}
            navigation={definition}
          />
        </React.Suspense>
      )}
    </div>
  )
}
