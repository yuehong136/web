import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { StatusDot } from '@/components/patterns/status-dot'

interface ChatSettingsFooterProps {
  onCancel: () => void
  onSave?: () => void
  saving: boolean
  /** Edits that answers do not follow yet. */
  unsaved: boolean
  /** A variable without a name of its own keeps the settings from being saved. */
  invalid: boolean
  /** Where the whole app is edited. */
  studioHref?: string
}

export function ChatSettingsFooter({
  onCancel,
  onSave,
  saving,
  unsaved,
  invalid,
  studioHref,
}: ChatSettingsFooterProps) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-space-sm border-t border-line-subtle p-4">
      {invalid && (
        <p role="alert" className="text-xs text-danger-fg">
          {t('chat.settings.variableInvalid')}
        </p>
      )}
      <output aria-live="polite" className={unsaved ? 'flex' : 'sr-only'}>
        {unsaved ? (
          <StatusDot tone="warning" label={t('chat.settings.unsaved')} />
        ) : null}
      </output>
      <div className="flex items-center gap-space-sm">
        {studioHref ? (
          <Button variant="link" asChild className="mr-auto px-0">
            <Link to={studioHref}>{t('chat.settings.editInStudio')}</Link>
          </Button>
        ) : null}
        <Button variant="outline" onClick={onCancel} className="ml-auto">
          {t('common.cancel')}
        </Button>
        {onSave && (
          <Button onClick={onSave} disabled={saving || invalid}>
            {saving ? t('common.saving') : t('common.save')}
          </Button>
        )}
      </div>
    </div>
  )
}
