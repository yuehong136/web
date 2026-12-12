import { useTranslation } from 'react-i18next'
import { Check, History } from 'lucide-react'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { Button } from '@/components/ui/button'
import { useDialogApps } from '@/hooks/use-dialog-apps'
import type { DialogApp } from '@/types/api'
import { matchesChoice, PICKER_ITEM, PickerResults } from './picker-results'

interface AppListProps {
  selectedAppIds: string[]
  onSelectApp: (app: DialogApp, conversationId?: string | null) => void
  onHistory: (app: DialogApp) => void
  searchTerm: string
}

/** App selection and opening past sessions are separate touch and keyboard targets. */
export function AppList({
  selectedAppIds,
  onSelectApp,
  onHistory,
  searchTerm,
}: AppListProps) {
  const { t } = useTranslation()
  const { data = [], isLoading, isError, refetch } = useDialogApps()
  const apps = data.filter(
    (app) =>
      app.status === '1' &&
      matchesChoice(searchTerm, app.name, app.description),
  )
  return (
    <PickerResults
      label={t('home.skillPanel.apps')}
      loading={isLoading}
      error={isError}
      errorMessage={t('home.skillPanel.loadAppsFailed')}
      onRetry={refetch}
      empty={t(
        searchTerm.trim()
          ? 'home.skillPanel.noAppMatch'
          : 'home.skillPanel.noApps',
      )}
    >
      {apps.map((app) => {
        const active = selectedAppIds.includes(app.id)
        const historyLabel = t('home.skillPanel.historyTitle', {
          name: app.name,
        })
        return (
          <li key={app.id} className="flex min-w-0 items-center gap-space-xs">
            <button
              type="button"
              data-picker-item=""
              aria-pressed={active}
              onClick={() => onSelectApp(app, null)}
              className={PICKER_ITEM}
            >
              <EntityAvatar
                name={app.name}
                src={app.icon}
                seed={app.id}
                badge="chat"
                size="md"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{app.name}</span>
                {app.description && (
                  <span className="block truncate text-xs text-fg-muted">
                    {app.description}
                  </span>
                )}
              </span>
              {active && (
                <Check
                  aria-hidden
                  className="size-icon-sm shrink-0 text-accent-fg"
                />
              )}
            </button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              data-picker-history={app.id}
              aria-label={historyLabel}
              title={historyLabel}
              onClick={() => onHistory(app)}
              className="size-9"
            >
              <History aria-hidden className="size-icon-sm" />
            </Button>
          </li>
        )
      })}
    </PickerResults>
  )
}
