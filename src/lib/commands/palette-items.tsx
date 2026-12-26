import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Home,
  Monitor,
  Moon,
  PanelLeft,
  Plus,
  Search,
  Settings,
  Sun,
  type LucideIcon,
} from 'lucide-react'
import { ROUTES } from '@/constants'
import { navItems } from '@/components/layout/sidebar-config'
import { settingsPages } from '@/pages/settings/settings-registry'
import { setTheme, Theme } from '@/themes'
import { getCommandShortcutKeys } from './keyboard'
import { matchesQuery } from './match'
import { ProductCommandId, type ProductCommand } from './types'

/** Result groups, in display order. */
export const PALETTE_GROUPS = [
  'recent',
  'conversations',
  'knowledge',
  'apps',
  'agents',
  'connectors',
  'navigation',
  'commands',
  'settings',
  'ask',
] as const
export type PaletteGroup = (typeof PALETTE_GROUPS)[number]

/** What the scope switch narrows to. */
export const PALETTE_SCOPES = [
  'all',
  'conversations',
  'knowledge',
  'apps',
  'commands',
] as const
export type PaletteScope = (typeof PALETTE_SCOPES)[number]

/** Groups that share a scope with others; asking belongs to every scope. */
const sharedScopes: Partial<Record<PaletteGroup, PaletteScope>> = {
  recent: 'commands',
  agents: 'apps',
  connectors: 'apps',
  settings: 'commands',
  navigation: 'commands',
}

export const groupInScope = (group: PaletteGroup, scope: PaletteScope) =>
  scope === 'all' || group === 'ask' || (sharedScopes[group] ?? group) === scope

export interface PaletteItem {
  /** Stable item identity; command items keep their command id in it. */
  value: string
  group: PaletteGroup
  title: string
  subtitle?: string
  /** Trailing note such as a relative time. */
  meta?: string
  keys?: readonly string[]
  icon: React.ReactNode
  /** Extra text that matches the query without being shown. */
  keywords?: string
  /** The name it is remembered by: the path of a page, or a command's own. */
  recent?: string
  disabled?: boolean
  run: () => void
}

/** Marks the first occurrence of the whole query, case-insensitively. */
export const highlightMatch = (text: string, query: string) => {
  const needle = query.trim().toLocaleLowerCase()
  const index = needle ? text.toLocaleLowerCase().indexOf(needle) : -1
  if (index < 0) return text
  return (
    <>
      {text.slice(0, index)}
      <mark className="bg-transparent font-semibold text-accent-fg">
        {text.slice(index, index + needle.length)}
      </mark>
      {text.slice(index + needle.length)}
    </>
  )
}

const icon = (Icon: LucideIcon) => (
  <Icon className="size-icon-sm text-fg-subtle" aria-hidden="true" />
)

const commandIcons: Partial<Record<ProductCommandId, LucideIcon>> = {
  [ProductCommandId.NEW_CONVERSATION]: Plus,
  [ProductCommandId.TOGGLE_SIDEBAR]: PanelLeft,
  [ProductCommandId.NAVIGATE_HOME]: Home,
  [ProductCommandId.NAVIGATE_SEARCH]: Search,
  [ProductCommandId.NAVIGATE_SETTINGS]: Settings,
  [ProductCommandId.NAVIGATE_BACK]: ArrowLeft,
  [ProductCommandId.NAVIGATE_FORWARD]: ArrowRight,
}

const navigationCommands = new Set<ProductCommandId>([
  ProductCommandId.NAVIGATE_HOME,
  ProductCommandId.NAVIGATE_SEARCH,
  ProductCommandId.NAVIGATE_SETTINGS,
])

/** Remembered as the page they open, or as themselves; "back" is neither. */
const commandRecents: Partial<Record<ProductCommandId, string>> = {
  [ProductCommandId.NAVIGATE_HOME]: ROUTES.HOME,
  [ProductCommandId.NAVIGATE_SEARCH]: ROUTES.SEARCH,
  [ProductCommandId.NEW_CONVERSATION]: 'new-conversation',
  [ProductCommandId.TOGGLE_SIDEBAR]: 'toggle-sidebar',
}

/** Listed already: two by `NAVIGATE_*`, the connectors as a settings page. */
const listedElsewhere = new Set<string>([
  ROUTES.HOME,
  ROUTES.SEARCH,
  ROUTES.MCP_SERVERS,
])

/**
 * Registered product commands, the workspace and settings pages and the theme
 * switch, filtered by the query. Data-backed results live in
 * `palette-entity-items`.
 */
export const usePaletteCommandItems = ({
  commands,
  query,
  onExecute,
  onClose,
}: {
  commands: ProductCommand[]
  query: string
  onExecute: (command: ProductCommand) => void
  onClose: () => void
}): PaletteItem[] => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return React.useMemo(() => {
    const registered = commands
      .filter((command) => command.id !== ProductCommandId.OPEN_PALETTE)
      .map<PaletteItem>((command) => ({
        value: `command ${command.id}`,
        group: navigationCommands.has(command.id) ? 'navigation' : 'commands',
        title: t(command.titleKey, command.fallbackTitle),
        keys: getCommandShortcutKeys(command.id),
        icon: icon(commandIcons[command.id] ?? ArrowRight),
        keywords: command.id,
        recent: commandRecents[command.id],
        disabled: command.isEnabled?.() === false,
        run: () => onExecute(command),
      }))
    const destinations = navItems
      .filter((item) => !listedElsewhere.has(item.href))
      .map<PaletteItem>((item) => ({
        value: `navigation ${item.href}`,
        group: 'navigation',
        title: t('desktop.commands.goTo', { name: t(item.titleKey) }),
        icon: icon(item.icon as LucideIcon),
        keywords: item.href,
        recent: item.href,
        run: () => {
          navigate(item.href)
          onClose()
        },
      }))
    const settings = settingsPages.map<PaletteItem>((page) => ({
      value: `settings ${page.path}`,
      group: 'settings',
      title: t(`layout.pageTitles.${page.title}`),
      // Search lists them under a heading that says so; the recents do not.
      subtitle: query.trim() ? undefined : t('layout.pageTitles.settings'),
      meta: page.admin ? t('desktop.commands.palette.admin') : undefined,
      icon: icon(page.icon),
      keywords: page.keywords,
      recent: page.path,
      run: () => {
        navigate(page.path)
        onClose()
      },
    }))
    const themes = (
      [
        [Theme.LIGHT, Sun, 'desktop.commands.themeLight'],
        [Theme.DARK, Moon, 'desktop.commands.themeDark'],
        [Theme.SYSTEM, Monitor, 'desktop.commands.themeSystem'],
      ] as const
    ).map<PaletteItem>(([theme, Icon, key]) => ({
      value: `theme ${theme}`,
      group: 'commands',
      title: t(key),
      icon: icon(Icon),
      keywords: `theme ${theme}`,
      recent: `theme-${theme}`,
      run: () => {
        setTheme(theme)
        onClose()
      },
    }))
    return [...registered, ...destinations, ...settings, ...themes].filter(
      (item) => matchesQuery(`${item.title} ${item.keywords ?? ''}`, query),
    )
  }, [commands, navigate, onClose, onExecute, query, t])
}

const RECENT_LIMIT = 5

/**
 * Before anything is typed, the pages and commands used last come first, each
 * taken out of its own group. Settings pages show here or as search results:
 * the full list of them is the settings menu.
 */
export const leadWithRecent = (
  items: PaletteItem[],
  recents: readonly string[],
  pathname: string,
): PaletteItem[] => {
  const recent = new Set<PaletteItem>()
  for (const id of recents) {
    const item = items.find(
      (candidate) =>
        candidate.recent === id ||
        // A page inside a settings page counts as that page.
        (candidate.group === 'settings' && id.startsWith(candidate.recent!)),
    )
    const isHere = item?.recent?.startsWith('/')
      ? pathname.startsWith(item.recent)
      : item?.disabled
    if (item && !isHere && recent.size < RECENT_LIMIT) recent.add(item)
  }
  return [
    ...[...recent].map((item) => ({ ...item, group: 'recent' as const })),
    ...items.filter((item) => !recent.has(item) && item.group !== 'settings'),
  ]
}
