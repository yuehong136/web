import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Play, RefreshCw, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import type { SyncChange } from '@/hooks/use-datasource-request'
import { DataSourceStatus } from '../types'
import { isDataSourceActive } from './sync-status'

/**
 * Stop, resume or retry, and "sync now". Unsaved changes hold them all: they
 * would run with the settings that are about to be replaced.
 */
export function SyncActions({
  status,
  linked,
  held,
  heldReasonId,
  pending,
  onChange,
}: {
  status: DataSourceStatus
  /** False when no knowledge base would receive anything. */
  linked?: boolean
  held: boolean
  heldReasonId: string
  pending?: SyncChange
  onChange: (change: SyncChange, options?: { onSettled: () => void }) => void
}) {
  const { t } = useTranslation()
  const [restarting, setRestarting] = useState(false)
  // The first save starts a new source; there is nothing to stop or resume.
  if (status === DataSourceStatus.PENDING) return null

  const active = isDataSourceActive(status)
  const running = status === DataSourceStatus.RUNNING
  const failed = status === DataSourceStatus.FAILED
  const toggle: SyncChange = active ? 'stop' : 'resume'
  const ToggleIcon = active ? Square : failed ? RefreshCw : Play
  // Without a knowledge base, linking one is the next step.
  const unlinked = linked === false
  const button = (change: SyncChange, onPress: () => void) => ({
    type: 'button' as const,
    disabled: held,
    'aria-describedby': held ? heldReasonId : undefined,
    // Not `disabled` while waiting: that would drop the keyboard focus.
    'aria-disabled': pending ? true : undefined,
    'aria-busy': pending === change ? true : undefined,
    onClick: () => {
      if (!pending) onPress()
    },
  })

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-space-sm">
      <Button
        {...button(toggle, () => onChange(toggle))}
        variant={active || unlinked ? 'outline' : 'default'}
      >
        <ToggleIcon aria-hidden="true" />
        {t(
          active
            ? 'datasource.stop'
            : failed
              ? 'datasource.sync.retry'
              : 'datasource.resume',
        )}
      </Button>
      {active && !unlinked ? (
        <Button
          {...button('syncNow', () =>
            running ? setRestarting(true) : onChange('syncNow'),
          )}
          variant={running ? 'outline' : 'default'}
        >
          <RefreshCw
            aria-hidden="true"
            className={
              pending === 'syncNow'
                ? 'animate-spin motion-reduce:animate-none'
                : undefined
            }
          />
          {t(running ? 'datasource.sync.restart' : 'datasource.sync.now')}
        </Button>
      ) : null}
      <ConfirmDialog
        open={restarting}
        onOpenChange={setRestarting}
        title={t('datasource.sync.restartTitle')}
        description={t('datasource.sync.restartDescription')}
        confirmLabel={t('datasource.sync.restart')}
        cancelLabel={t('common.cancel')}
        pending={pending === 'syncNow'}
        onConfirm={() =>
          onChange('syncNow', { onSettled: () => setRestarting(false) })
        }
      />
    </div>
  )
}
