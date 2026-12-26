import React from 'react'
import { Settings } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { Tooltip } from '@/components/ui/tooltip'
import { useCurrentUserAvatar } from '@/hooks/use-current-user-avatar'
import { cn } from '@/lib/utils'
import { ProductCommandId, useApplicationCommands } from '@/lib/commands'
import { DesktopActivity, useUIStore } from '@/stores/ui'
import { desktopActivityIcons } from './desktop-navigation'
import { BrandGlyph } from '../brand-glyph'
import { HomeActivityMark, useHomeActivityLabel } from '../home-activity-mark'

const activities = Object.values(DesktopActivity)

export const ActivityRail: React.FC = () => {
  const { t } = useTranslation()
  const { execute } = useApplicationCommands()
  const active = useUIStore((state) => state.desktopActivity)
  const setActive = useUIStore((state) => state.setDesktopActivity)
  const setCollapsed = useUIStore((state) => state.setDesktopSidebarCollapsed)
  const avatar = useCurrentUserAvatar()
  const homeActivity = useHomeActivityLabel()
  const homeActivityId = React.useId()

  const selectActivity = (activity: DesktopActivity) => {
    setActive(activity)
    setCollapsed(false)
  }

  return (
    <aside
      className="flex h-full w-16 shrink-0 flex-col items-center border-r border-line-subtle bg-canvas py-space-sm"
      aria-label={t('desktop.activityRail.label')}
    >
      <button
        type="button"
        className="mb-space-md flex size-10 items-center justify-center rounded-radius-lg focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:outline-hidden"
        onClick={() => void execute(ProductCommandId.NAVIGATE_HOME)}
        aria-label={t('desktop.activityRail.home')}
      >
        <BrandGlyph className="text-fg" />
      </button>

      <nav className="flex flex-1 flex-col gap-space-xs">
        {activities.map((activity) => {
          const Icon = desktopActivityIcons[activity]
          const label = t(`desktop.activities.${activity}`)
          const selected = activity === active
          const note =
            activity === DesktopActivity.WORK ? homeActivity : undefined
          return (
            <Tooltip
              key={activity}
              content={note ? `${label}\n${note}` : label}
              position="right"
            >
              <button
                type="button"
                className={cn(
                  'flex size-10 items-center justify-center rounded-radius-lg focus-ring-inset transition-colors',
                  selected
                    ? 'bg-fill-selected text-fg'
                    : 'text-fg-muted hover:bg-fill-hover hover:text-fg',
                )}
                aria-label={label}
                aria-describedby={note && homeActivityId}
                aria-pressed={selected}
                onClick={() => selectActivity(activity)}
              >
                <span className="relative">
                  <Icon className="size-icon-md" aria-hidden="true" />
                  {note && (
                    <>
                      <HomeActivityMark className="absolute -top-space-2xs -right-space-xs" />
                      <span id={homeActivityId} className="sr-only">
                        {note}
                      </span>
                    </>
                  )}
                </span>
              </button>
            </Tooltip>
          )
        })}
      </nav>

      <div className="flex flex-col gap-space-xs">
        <Tooltip content={t('layout.sidebar.settings')} position="right">
          <button
            type="button"
            className="flex size-10 items-center justify-center rounded-radius-lg text-fg-muted outline-hidden transition-colors hover:bg-fill-hover hover:text-fg focus-visible:ring-2 focus-visible:ring-line-focus"
            aria-label={t('layout.sidebar.settings')}
            onClick={() => void execute(ProductCommandId.NAVIGATE_SETTINGS)}
          >
            <Settings className="size-icon-md" aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip content={t('layout.sidebar.profile')} position="right">
          <button
            type="button"
            className="flex size-10 items-center justify-center rounded-radius-full outline-hidden transition-colors hover:bg-fill-hover focus-visible:ring-2 focus-visible:ring-line-focus"
            aria-label={t('layout.sidebar.profile')}
            onClick={() => void execute(ProductCommandId.NAVIGATE_SETTINGS)}
          >
            <EntityAvatar {...avatar} size="md" shape="circle" />
          </button>
        </Tooltip>
      </div>
    </aside>
  )
}
