import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ListChecks, RotateCcw, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import type { useModelVerification } from './use-model-verification'

export function ModelBatchVerification({
  verification,
  disabled,
}: {
  verification: ReturnType<typeof useModelVerification>
  disabled: boolean
}) {
  const { t } = useTranslation()
  const [confirm, setConfirm] = useState<'all' | 'failed' | null>(null)
  const { total, failed, passed, busy, stopped } = verification
  const retry = confirm === 'failed'
  const title = retry
    ? t('settings.models.batchTest.retry', { count: failed })
    : t('settings.models.batchTest.check', { count: total })
  if (!total) return null
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-space-sm">
      <output className="text-xs text-fg-muted tabular-nums" aria-atomic>
        {stopped && t('settings.models.batchTest.stopped')}
        {busy
          ? t('settings.models.batchTest.progress', {
              done: passed + failed,
              total,
            })
          : passed + failed > 0 &&
            t('settings.models.batchTest.result', { passed, failed })}
      </output>
      {busy ? (
        <Button size="sm" variant="outline" onClick={verification.stop}>
          <Square aria-hidden className="size-icon-xs" />
          {t('settings.models.batchTest.stop')}
        </Button>
      ) : (
        <>
          {failed > 0 && (
            <Button
              size="sm"
              variant="ghost"
              disabled={disabled}
              onClick={() => setConfirm('failed')}
            >
              <RotateCcw aria-hidden className="size-icon-sm" />
              {t('settings.models.batchTest.retry', { count: failed })}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => setConfirm('all')}
          >
            <ListChecks aria-hidden className="size-icon-sm" />
            {t('settings.models.batchTest.check', { count: total })}
          </Button>
        </>
      )}
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        title={title}
        confirmLabel={title}
        confirmDisabled={disabled || busy}
        description={t(
          retry
            ? 'settings.models.batchTest.retryDetail'
            : 'settings.models.batchTest.detail',
        )}
        onConfirm={() => {
          setConfirm(null)
          verification.start(retry)
        }}
      />
    </div>
  )
}
