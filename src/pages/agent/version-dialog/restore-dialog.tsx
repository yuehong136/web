import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArchiveRestore } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import type { AgentDsl } from '@/types/agent'
import { useSaveGraph } from '../hooks/use-save-graph'
import {
  offerUndo,
  replaceCanvas,
  RestoreError,
  type FailedStep,
  type Replacement,
} from './restore'

/** Whom it concerns: nobody else, those who use the published version, or
 * whatever always runs the newest canvas. */
export type Audience = 'draft' | 'published' | 'webhook' | 'pipeline'

export interface RestoreSource {
  /** Read before anything is saved: saving can drop the oldest version. */
  dsl: AgentDsl
  name: string
  /** Empty when the server does not tell. */
  time: string
  audience: Audience
}

const failures = {
  keep: 'agent.delivery.checkpoint.restoreKeepFailed',
  replace: 'agent.delivery.checkpoint.restoreFailed',
  answer: 'agent.delivery.checkpoint.restoreUnanswered',
} as const satisfies Record<FailedStep, string>

export function RestoreDialog({
  canvasId,
  source,
  onClose,
  onRestored,
  onSettled,
}: {
  canvasId: string
  source: RestoreSource
  onClose: () => void
  onRestored: () => void
  onSettled?: (saved: boolean) => void
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const { saveGraph } = useSaveGraph(canvasId, false)
  const [replacement] = useState<Replacement>(() => ({
    client,
    canvasId,
    save: saveGraph,
    dsl: source.dsl,
  }))
  const locked = useRef(false)
  const restoring = useMutation({
    retry: false,
    gcTime: 0,
    // Without a connection it fails and can be repeated, instead of waiting.
    networkMode: 'always',
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: () => replaceCanvas(replacement),
    onSuccess: () => {
      onRestored()
      offerUndo(replacement, {
        title: t('agent.delivery.checkpoint.restored', {
          version: source.time || source.name,
        }),
        t,
        onSettled,
      })
      onSettled?.(true)
    },
    onError: () => {
      locked.current = false
      onSettled?.(false)
    },
  })
  const { error, isPending } = restoring

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      icon={<ArchiveRestore />}
      title={t('agent.delivery.checkpoint.restoreTitle')}
      description={t(
        `agent.delivery.checkpoint.restoreHint.${source.audience}`,
      )}
      pending={isPending}
      confirmLabel={t(
        isPending
          ? 'agent.delivery.checkpoint.restoring'
          : error
            ? 'common.retry'
            : 'agent.delivery.checkpoint.restore',
      )}
      onConfirm={() => {
        if (locked.current) return
        locked.current = true
        restoring.mutate()
      }}
    >
      <div className="space-y-space-base">
        <div className="space-y-space-2xs rounded-radius-lg bg-sunken p-space-base">
          <p className="font-medium wrap-anywhere">{source.name}</p>
          {source.time && (
            <p className="text-xs text-fg-muted">{source.time}</p>
          )}
        </div>
        {error && !isPending && (
          <p role="alert" className="leading-relaxed text-danger-fg">
            {t(
              failures[error instanceof RestoreError ? error.step : 'replace'],
            )}
          </p>
        )}
      </div>
    </ConfirmDialog>
  )
}
