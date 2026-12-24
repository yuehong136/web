import React from 'react'
import { MessageSquarePlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { NavLink, useNavigate } from 'react-router-dom'
import { PageEmptyState } from '@/components/patterns/page-states'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/constants'
import { ProductCommandId, useApplicationCommands } from '@/lib/commands'
import { cn } from '@/lib/utils'
import { useHomeStore } from '@/stores/home'
import { DesktopActivity, useUIStore } from '@/stores/ui'
import { SidebarConversations } from '../SidebarConversations'
import { desktopNavigationItems } from './desktop-navigation'

const DesktopConversationPanel: React.FC = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { execute } = useApplicationCommands()
  const selectedApp = useHomeStore((state) => state.selectedApps[0])
  const conversationId = useHomeStore((state) => state.selectedConversationId)
  const selectConversation = useHomeStore((state) => state.selectConversation)
  // Stable, so that the list draws only the rows that change.
  const openConversation = React.useCallback(
    (id: string) => {
      selectConversation(id)
      navigate(ROUTES.HOME)
    },
    [navigate, selectConversation],
  )

  if (!selectedApp) {
    return (
      <PageEmptyState
        compact
        data-desktop-conversations-empty
        className="min-h-0 [&>div]:p-space-sm"
        icon={<MessageSquarePlus className="size-icon-lg" aria-hidden="true" />}
        title={t('desktop.conversations.emptyTitle')}
        description={t('desktop.conversations.emptyDescription')}
        action={
          <Button
            size="sm"
            variant="outline"
            onClick={() => void execute(ProductCommandId.NAVIGATE_HOME)}
          >
            {t('desktop.conversations.chooseApp')}
          </Button>
        }
      />
    )
  }

  return (
    <SidebarConversations
      appId={selectedApp.id}
      appName={selectedApp.name}
      appIcon={selectedApp.icon}
      currentConversationId={conversationId}
      onSelectConversation={openConversation}
      onCreateNew={() => void execute(ProductCommandId.NEW_CONVERSATION)}
      isCollapsed={false}
    />
  )
}

export const DesktopContextPanel: React.FC = () => {
  const { t } = useTranslation()
  const activity = useUIStore((state) => state.desktopActivity)
  const { execute } = useApplicationCommands()
  const items = desktopNavigationItems[activity]

  return (
    <aside className="flex h-full min-w-0 flex-col bg-canvas">
      <header className="border-b border-line-subtle px-space-md py-space-base">
        <p className="text-xs font-medium tracking-wide text-fg-subtle uppercase">
          {t('desktop.workbench.context')}
        </p>
        <h2 className="mt-space-xs text-base font-semibold text-fg">
          {t(`desktop.activities.${activity}`)}
        </h2>
      </header>

      <nav className="space-y-space-2xs p-space-sm">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.href}
              to={item.href}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-space-sm rounded-radius-lg px-space-sm py-space-sm text-sm outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-line-focus',
                  isActive
                    ? 'bg-fill-selected text-fg'
                    : 'text-fg-muted hover:bg-fill-hover hover:text-fg',
                )
              }
            >
              <Icon className="size-icon-sm" aria-hidden="true" />
              <span>{t(item.labelKey, item.fallbackLabel)}</span>
            </NavLink>
          )
        })}
      </nav>

      {activity === DesktopActivity.WORK ? (
        <>
          <div className="mx-space-sm border-t border-line-subtle" />
          <div className="px-space-sm pt-space-sm">
            <Button
              size="sm"
              className="w-full"
              onClick={() => void execute(ProductCommandId.NEW_CONVERSATION)}
            >
              <MessageSquarePlus className="size-icon-sm" aria-hidden="true" />
              {t('desktop.commands.newConversation')}
            </Button>
          </div>
          <DesktopConversationPanel />
        </>
      ) : (
        <div className="flex-1" />
      )}
    </aside>
  )
}
