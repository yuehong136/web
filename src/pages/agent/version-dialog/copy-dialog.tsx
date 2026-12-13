import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, CopyPlus, ExternalLink } from 'lucide-react'
import { agentAPI } from '@/api/agent'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { agentQueryKeys } from '@/hooks/agent-query-keys'
import { buildAgentCanvasPath } from '@/lib/agent'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { privateCopy, type Snapshot } from './snapshot'

export type CopySource = {
  versionId: string
  label: string
  snapshot: Snapshot
}

export function CopyDialog({
  canvasId,
  title,
  source,
  embedded,
  onClose,
}: {
  canvasId: string
  title: string
  source: CopySource
  embedded?: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [name, setName] = useState(() =>
    t('agent.delivery.checkpoint.copyDefault', { title: title.slice(0, 230) }),
  )
  const locked = useRef(false)
  const creation = useMutation({
    retry: false,
    gcTime: 0,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (nextName: string) => {
      const id = await agentAPI.createAgentFromVersion(
        nextName,
        privateCopy(source.snapshot),
      )
      if (id === canvasId || id === source.versionId)
        throw new Error('Unexpected copy identity')
      return id
    },
    onSettled: () => {
      // A dropped response can arrive after the server created the copy.
      void client.invalidateQueries({ queryKey: agentQueryKeys.lists() })
      void client.invalidateQueries({ queryKey: agentQueryKeys.tagCounts() })
    },
    onError: () => {
      locked.current = false
    },
  })
  function create() {
    if (!name.trim() || name.trim() === title.trim() || locked.current) return
    locked.current = true
    creation.mutate(name.trim())
  }
  const same = name.trim() === title.trim()
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !creation.isPending) onClose()
      }}
    >
      <DialogContent
        size="md"
        modal
        closeOnOverlayClick={false}
        showCloseButton={!creation.isPending}
        className="scroll-area max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-space-sm">
            {creation.isSuccess ? (
              <CircleCheck
                aria-hidden
                className="size-icon-md shrink-0 text-success-fg"
              />
            ) : (
              <CopyPlus
                aria-hidden
                className="size-icon-md shrink-0 text-accent-fg"
              />
            )}
            {t(
              creation.isSuccess
                ? 'agent.delivery.checkpoint.copyDone'
                : 'agent.delivery.checkpoint.copyTitle',
            )}
          </DialogTitle>
          <DialogDescription className="leading-relaxed">
            {t('agent.delivery.checkpoint.copyHint')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-space-md px-space-lg pb-space-lg">
          {creation.isSuccess ? (
            <>
              <div className="space-y-space-xs" aria-live="polite">
                <p className="font-medium wrap-anywhere">
                  {creation.variables}
                </p>
                <p className="text-sm text-fg-muted">
                  {t('agent.delivery.checkpoint.copyInList')}
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-space-sm">
                <Button type="button" variant="outline" onClick={onClose}>
                  {t('common.close')}
                </Button>
                {!embedded && (
                  <Button asChild>
                    <a
                      href={buildAgentCanvasPath(creation.data)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t('agent.delivery.checkpoint.openCopy')}
                      <ExternalLink aria-hidden />
                    </a>
                  </Button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="space-y-space-xs rounded-radius-lg bg-sunken p-space-base text-sm">
                <p className="text-xs text-fg-muted">
                  {t('agent.delivery.checkpoint.source')}
                </p>
                <p className="font-medium wrap-anywhere">{source.label}</p>
              </div>
              <Input
                label={t('agent.delivery.checkpoint.copyName')}
                maxLength={255}
                value={name}
                disabled={creation.isPending}
                error={
                  same
                    ? t('agent.delivery.checkpoint.differentTitle')
                    : undefined
                }
                onChange={(e) => setName(e.target.value)}
              />
              <p className="text-xs leading-relaxed text-fg-muted">
                {t('agent.delivery.checkpoint.omitted')}
              </p>
              {creation.isError && (
                <p
                  role="alert"
                  className="text-sm leading-relaxed text-danger-fg"
                >
                  {t('agent.delivery.checkpoint.copyFailed')}{' '}
                  {!embedded && (
                    <a
                      className="text-accent-fg underline focus-ring"
                      href="/agents"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t('agent.editor.backToList')}
                      <ExternalLink
                        aria-hidden
                        className="ms-space-xs inline size-icon-xs"
                      />
                    </a>
                  )}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-space-sm">
                <Button
                  type="button"
                  variant="outline"
                  disabled={creation.isPending}
                  onClick={onClose}
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="button"
                  loading={creation.isPending}
                  disabled={!name.trim() || same}
                  onClick={create}
                >
                  {t(
                    creation.isPending
                      ? 'agent.delivery.checkpoint.creating'
                      : creation.isError
                        ? 'agent.delivery.checkpoint.retryCopy'
                        : 'agent.delivery.checkpoint.copy',
                  )}
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
