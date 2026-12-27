import type { FC } from 'react'
import { MessageSquare, Search } from 'lucide-react'
import type { TFunction } from 'i18next'
import { Link } from 'react-router-dom'
import { PageEmptyState } from '@/components/patterns/page-states'
import { ManagedSecondaryNavigation } from '@/components/layout/workbench-navigation'
import { ROUTES } from '@/constants'
import type { ListPaging } from '@/hooks/use-chat-request'
import { conversationPath } from '@/lib/conversation-address'
import { cn } from '@/lib/utils'
import type { DialogApp } from '@/types/api'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { EXPLORE_MARKET, NEW_CHAT } from '../hooks/use-explore-address'
import { ExploreTopics, type ExploreTopicsProps } from './explore-topics'

export type ExploreTab = 'workspace' | 'topics'
export type ExploreMode = 'chat' | 'market'

interface ExploreSidebarProps {
  activeTab: ExploreTab
  mode: ExploreMode
  selectedApp: string
  /** The selected app, as far as it is known. */
  app?: DialogApp
  dialogApps: DialogApp[]
  dialogAppsLoading: boolean
  dialogAppsError: unknown
  dialogConversations: ExploreTopicsProps['conversations']
  dialogConversationsLoading: boolean
  dialogConversationsError: unknown
  dialogConversationsPaging: ListPaging
  activeConversationKey?: string
  /** Names that could not be saved, by conversation. */
  failedConversationNames: ExploreTopicsProps['failedNames']
  t: TFunction
  onTabChange: (tab: ExploreTab) => void
  onCreateConversation: () => void
  onRenameConversation: ExploreTopicsProps['onRename']
  onDiscardConversationName: ExploreTopicsProps['onDiscardRename']
  onDeleteConversation: ExploreTopicsProps['onDelete']
}

const TAB_ITEMS: ExploreTab[] = ['workspace', 'topics']

const getTabLabel = (tab: ExploreTab, t: TFunction) =>
  tab === 'workspace' ? t('explore.tabs.workspace') : t('explore.tabs.topics')

const ExploreSidebarPanel: FC<ExploreSidebarProps> = ({
  activeTab,
  mode,
  selectedApp,
  app: currentApp,
  dialogApps,
  dialogAppsLoading,
  dialogAppsError,
  dialogConversations,
  dialogConversationsLoading,
  dialogConversationsError,
  dialogConversationsPaging,
  activeConversationKey,
  failedConversationNames,
  t,
  onTabChange,
  onCreateConversation,
  onRenameConversation,
  onDiscardConversationName,
  onDeleteConversation,
}) => {
  return (
    <aside className="flex h-full w-full min-w-0 flex-col bg-canvas">
      <div className="border-b border-line-subtle p-space-sm">
        <div
          className="grid grid-cols-2 gap-space-2xs rounded-radius-lg bg-sunken p-space-2xs"
          role="tablist"
          aria-label={t('explore.sidebar.navigation')}
        >
          {TAB_ITEMS.map((tab) => {
            const disabled = tab === 'topics' && !selectedApp
            const selected = activeTab === tab
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={selected}
                disabled={disabled}
                title={getTabLabel(tab, t)}
                onClick={() => onTabChange(tab)}
                className={cn(
                  'min-w-0 rounded-radius-md px-space-xs py-space-xs text-center text-sm font-medium text-fg-muted transition-colors',
                  'focus-ring-inset hover:bg-fill-hover hover:text-fg',
                  selected && 'bg-fill-selected text-fg',
                  disabled && 'cursor-not-allowed opacity-50',
                )}
              >
                <span className="block truncate">{getTabLabel(tab, t)}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {activeTab === 'workspace' ? (
          <>
            <div className="p-space-sm">
              <Link
                to={EXPLORE_MARKET}
                aria-current={mode === 'market' ? 'true' : undefined}
                className={cn(
                  'flex min-h-[var(--control-height-sm)] w-full items-center gap-space-sm rounded-radius-md px-space-sm py-space-xs text-left text-sm font-medium text-fg-muted transition-colors',
                  'focus-ring-inset hover:bg-fill-hover hover:text-fg',
                  mode === 'market' && 'bg-fill-selected text-fg',
                )}
              >
                <Search className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {t('explore.sidebar.discover')}
                </span>
              </Link>
            </div>

            <div className="mx-space-sm border-t border-line-subtle" />

            <div className="min-h-0 flex-1 space-y-space-2xs overflow-y-auto p-space-sm">
              {dialogAppsLoading ? (
                <div className="py-space-xl text-center text-sm text-fg-subtle">
                  {t('explore.sidebar.loadingApps')}
                </div>
              ) : dialogAppsError ? (
                <div className="py-space-xl text-center text-sm text-danger-fg">
                  {t('explore.sidebar.loadFailed')}
                </div>
              ) : dialogApps.length === 0 ? (
                <div className="py-space-xl text-center text-sm text-fg-subtle">
                  {t('explore.sidebar.noApps')}
                </div>
              ) : (
                dialogApps
                  .filter((app) => app.status === '1')
                  .map((app) => {
                    const selected = selectedApp === app.id && mode === 'chat'
                    return (
                      <Link
                        key={app.id}
                        to={conversationPath(ROUTES.EXPLORE, app.id)}
                        state={NEW_CHAT}
                        aria-current={selected ? 'true' : undefined}
                        title={app.name}
                        className={cn(
                          'flex min-h-[var(--control-height-sm)] w-full items-center gap-space-sm rounded-radius-md px-space-sm py-space-xs text-left text-sm text-fg-muted transition-colors',
                          'focus-ring-inset hover:bg-fill-hover hover:text-fg',
                          selected && 'bg-fill-selected text-fg',
                        )}
                      >
                        <EntityAvatar
                          name={app.name}
                          src={app.icon}
                          seed={app.id}
                          size="xs"
                        />
                        <span className="truncate">{app.name}</span>
                      </Link>
                    )
                  })
              )}
            </div>
          </>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {!selectedApp ? (
              <PageEmptyState
                compact
                icon={<MessageSquare className="h-6 w-6" />}
                title={t('explore.sidebar.selectAppFirst')}
              />
            ) : (
              <>
                <div className="border-b border-line-subtle p-space-sm">
                  <div className="flex items-center rounded-radius-lg bg-sunken p-space-sm">
                    <EntityAvatar
                      name={currentApp?.name}
                      src={currentApp?.icon}
                      seed={currentApp?.id}
                      size="sm"
                    />
                    <div className="ml-space-sm min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-fg">
                        {currentApp?.name}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  {dialogConversationsLoading ? (
                    <div className="px-space-base py-space-lg text-center text-sm text-fg-subtle">
                      {t('explore.conversations.loading')}
                    </div>
                  ) : dialogConversationsError ? (
                    <div className="px-space-base py-space-lg text-center text-sm text-danger-fg">
                      {t('explore.sidebar.loadFailed')}
                    </div>
                  ) : (
                    <ExploreTopics
                      key={selectedApp}
                      appId={selectedApp}
                      conversations={dialogConversations}
                      paging={dialogConversationsPaging}
                      activeKey={activeConversationKey}
                      failedNames={failedConversationNames}
                      t={t}
                      onCreate={onCreateConversation}
                      onRename={onRenameConversation}
                      onDiscardRename={onDiscardConversationName}
                      onDelete={onDeleteConversation}
                    />
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}

/**
 * The shell draws the panel again only when one of the panel's own props
 * changes, so the page keeps the handlers it passes the same between renders.
 */
export const ExploreSidebar: FC<ExploreSidebarProps> = (panel) => (
  <ManagedSecondaryNavigation
    section="explore"
    title={panel.t('layout.nav.explore')}
    fallbackClassName="h-full w-72 shrink-0"
  >
    <ExploreSidebarPanel {...panel} />
  </ManagedSecondaryNavigation>
)
