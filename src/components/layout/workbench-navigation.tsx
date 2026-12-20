import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { Settings, Rocket } from 'lucide-react'
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import { shallow } from 'zustand/vanilla/shallow'
import { ROUTES } from '@/constants'
import { useHomeStore } from '@/stores/home'
import type { ContextRailGroup } from '@/components/patterns/context-rail'
import { SidebarConversations } from '@/components/layout/SidebarConversations'
import { navItems } from '@/components/layout/sidebar-config'
import { Button } from '@/components/ui/button'

export type WorkbenchSection =
  'home' | 'explore' | 'knowledge' | 'agents' | 'tools' | 'settings'
export interface SecondaryNavigation {
  section: WorkbenchSection
  title: string
  groups: ContextRailGroup[]
  backLink?: { href: string; label: string }
  content?: React.ReactNode
  contentOnly?: boolean
  /** An empty domain rail can yield its space without rewriting a preference. */
  hasSecondaryContent?: boolean
  /** Route context displayed alongside the navigation toggle in the top bar. */
  header?: React.ReactNode
}

const NavigationContext = React.createContext<{
  definition: SecondaryNavigation | null
  register: React.Dispatch<React.SetStateAction<SecondaryNavigation | null>>
} | null>(null)
const NavigationRegistrationContext = React.createContext<React.Dispatch<
  React.SetStateAction<SecondaryNavigation | null>
> | null>(null)

export const WorkbenchNavigationProvider = ({
  children,
}: React.PropsWithChildren) => {
  const [definition, register] = React.useState<SecondaryNavigation | null>(
    null,
  )
  const value = React.useMemo(() => ({ definition, register }), [definition])
  return (
    <NavigationContext.Provider value={value}>
      <NavigationRegistrationContext.Provider value={register}>
        {children}
      </NavigationRegistrationContext.Provider>
    </NavigationContext.Provider>
  )
}

export const useWorkbenchNavigation = () => React.useContext(NavigationContext)

/** Route containers supply their navigation; the workbench owns its presentation. */
export const useRegisterSecondaryNavigation = (
  definition: SecondaryNavigation | null,
) => {
  const register = React.useContext(NavigationRegistrationContext)
  React.useEffect(() => {
    if (!register || !definition) return
    register(definition)
    return () =>
      register((current) => (current === definition ? null : current))
  }, [definition, register])
  return Boolean(register)
}

type PanelContent = StoreApi<React.ReactNode>

/** One element with the same type, key and props, as `React.memo` compares. */
const isSamePanel = (previous: React.ReactNode, next: React.ReactNode) =>
  previous === next ||
  (React.isValidElement(previous) &&
    React.isValidElement(next) &&
    previous.type === next.type &&
    previous.key === next.key &&
    shallow(previous.props, next.props))

/** Draws the page's panel wherever the shell placed the registration. */
const ManagedPanel = ({ content }: { content: PanelContent }) =>
  useStore(content)

/**
 * Existing feature containers contribute their panel without a second sidebar.
 *
 * What is registered depends on the section and title only. The panel travels
 * beside it in a store that only the shell's outlets read, so a page render
 * leaves the shell's navigation context as it was (the Slot/Fill registry of
 * `@wordpress/components` and the `tunnel-rat` In/Out pair work this way). The
 * outlets draw again when the panel changes: a new element, or for a single
 * element a new type, key or prop.
 */
export const ManagedSecondaryNavigation = ({
  section,
  title,
  children,
  fallbackClassName,
}: React.PropsWithChildren<{
  section: WorkbenchSection
  title: string
  fallbackClassName: string
}>) => {
  const [content] = React.useState(() =>
    createStore<React.ReactNode>(() => children),
  )
  // Before paint, so a changed panel shows in the frame of the page's change.
  React.useLayoutEffect(() => {
    if (!isSamePanel(content.getState(), children))
      content.setState(children, true)
  }, [content, children])
  const definition = React.useMemo(
    () => ({
      section,
      title,
      groups: [],
      content: <ManagedPanel content={content} />,
      contentOnly: true,
    }),
    [section, title, content],
  )
  const managed = useRegisterSecondaryNavigation(definition)
  return managed ? null : <div className={fallbackClassName}>{children}</div>
}

const isCreativePath = (pathname: string) =>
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

const HomeConversations = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const app = useHomeStore((state) => state.selectedApps[0])
  const conversationId = useHomeStore((state) => state.selectedConversationId)
  const selectConversation = useHomeStore((state) => state.selectConversation)
  const startNewConversation = useHomeStore(
    (state) => state.startNewConversation,
  )
  if (!app)
    return (
      <div className="flex flex-col items-start gap-space-sm px-space-base py-space-base">
        <p className="text-sm text-fg-muted">
          {t('layout.sidebar.chooseAppForConversations')}
        </p>
        <Button asChild variant="outline" size="sm">
          <Link to={ROUTES.EXPLORE}>{t('layout.sidebar.browseApps')}</Link>
        </Button>
      </div>
    )
  return (
    <SidebarConversations
      appId={app.id}
      appName={app.name}
      appIcon={app.icon}
      showCreate={false}
      currentConversationId={conversationId}
      isCollapsed={false}
      onSelectConversation={(id) => {
        selectConversation(id)
        navigate(ROUTES.HOME)
      }}
      onCreateNew={() => {
        startNewConversation()
        navigate(ROUTES.HOME)
      }}
    />
  )
}

export const useDefaultSecondaryNavigation = () => {
  const { t } = useTranslation()
  return React.useMemo(() => {
    const sections: Record<WorkbenchSection, SecondaryNavigation> = {
      home: {
        section: 'home',
        title: t('layout.nav.home'),
        groups: [],
        // "New chat" and "Search" keep the panel useful before an app is chosen.
        content: <HomeConversations />,
      },
      explore: {
        section: 'explore',
        title: t('layout.nav.explore'),
        groups: [],
      },
      knowledge: {
        section: 'knowledge',
        title: t('layout.nav.knowledge'),
        groups: [],
      },
      agents: { section: 'agents', title: t('layout.nav.agents'), groups: [] },
      tools: { section: 'tools', title: t('layout.nav.tools'), groups: [] },
      settings: {
        section: 'settings',
        title: t('layout.sidebar.settings'),
        groups: [
          {
            items: [
              {
                title: t('layout.sidebar.profile'),
                href: ROUTES.SETTINGS_PROFILE,
                icon: Settings,
              },
            ],
          },
        ],
      },
    }
    for (const item of navItems) {
      if (item.href === ROUTES.HOME) continue
      const section = sections[getWorkbenchSection(item.href)]
      if (!section.groups.length) section.groups.push({ items: [] })
      section.groups[0].items.push({
        title: t(item.titleKey),
        href: item.href,
        matcher: item.href === ROUTES.CREATIVE ? isCreativePath : undefined,
        icon: item.icon,
      })
    }
    sections.tools.groups[0].items.push({
      title: t('layout.nav.mcpPlayground'),
      // MCP chat lives on Home: pick services with "+" or @.
      href: ROUTES.HOME,
      icon: Rocket,
    })
    return sections
  }, [t])
}
