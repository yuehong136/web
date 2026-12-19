import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { agentQueryKeys } from '@/hooks/agent-query-keys'
import { resolveLocalizedText } from '@/lib/agent'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { toast } from '@/lib/toast'
import { useAuthStore } from '@/stores/auth'
import type { AgentFlow } from '@/types/agent'
import { duplicateAgent } from '../duplicate-agent'

export function DuplicateAgentDialog({
  source,
  ownerId,
  close,
}: {
  source: AgentFlow
  ownerId: string
  close: () => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState(() =>
    t('agents.copyTitle', {
      name: resolveLocalizedText(source.title, '').slice(0, 240),
    }),
  )
  const queryClient = useQueryClient()
  const locked = useRef(false)
  const copy = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: (title: string) =>
      duplicateAgent(
        source.id,
        title,
        ownerId,
        () => useAuthStore.getState().user?.id,
      ),
    retry: false,
    onSettled: () => {
      locked.current = false
      void queryClient.invalidateQueries({ queryKey: agentQueryKeys.lists() })
    },
  })
  const title = name.trim()
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !locked.current) close()
      }}
    >
      <DialogContent size="md">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!title || locked.current) return
            locked.current = true
            copy.mutate(title, {
              onSuccess: () => {
                toast.success(t('agents.copied', { name: title }))
                close()
              },
            })
          }}
        >
          <DialogHeader>
            <DialogTitle>{t('agents.duplicate')}</DialogTitle>
            <DialogDescription>{t('agents.copyNotice')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-space-sm px-space-xl pb-space-lg">
            <Input
              aria-label={t('agents.copyName')}
              value={name}
              maxLength={255}
              disabled={copy.isPending}
              onChange={(e) => setName(e.target.value)}
            />
            {copy.isError && (
              <p role="alert" className="text-sm text-danger-fg">
                {t('agents.copyFailed')}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={copy.isPending}
              onClick={close}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={!title || copy.isPending}>
              {t('agents.duplicate')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
