import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import type { IDataSourceLog } from '../types'
import { RawMessage } from './raw-message'
import { explainSyncError, type ConfigSection } from './sync-error'

const FIX_LABELS = {
  connection: 'datasource.sync.fixConnection',
  scope: 'datasource.sync.fixScope',
  schedule: 'datasource.sync.fixSchedule',
} as const

/** Why the last run failed in plain words, what to do, and the raw message. */
export function SyncFailure({
  log,
  onFix,
}: {
  log: IDataSourceLog
  onFix: (section: ConfigSection) => void
}) {
  const { t } = useTranslation()
  const { kind, count, section } = explainSyncError(log.error_msg)
  return (
    <div className="flex flex-col items-start gap-space-sm rounded-radius-lg bg-danger-soft p-space-base text-sm">
      <div>
        <p className="font-medium text-fg">
          {t(`datasource.syncError.${kind}.reason`, { count })}
        </p>
        <p className="mt-space-2xs text-fg-muted">
          {t(`datasource.syncError.${kind}.next`)}
        </p>
      </div>
      {section ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onFix(section)}
        >
          {t(FIX_LABELS[section])}
        </Button>
      ) : null}
      {log.error_msg ? (
        <Collapsible className="w-full min-w-0">
          <CollapsibleTrigger className="group/details flex items-center gap-space-2xs rounded-radius-sm text-xs text-fg-muted focus-ring hover:text-fg">
            <ChevronRight
              aria-hidden="true"
              className="size-icon-xs transition-transform group-data-panel-open/details:rotate-90"
            />
            {t('datasource.sync.technicalDetails')}
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-space-xs">
            <RawMessage message={log.error_msg} />
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  )
}
