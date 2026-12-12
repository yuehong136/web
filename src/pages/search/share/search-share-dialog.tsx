import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link2, Link2Off, Copy } from 'lucide-react'
import { searchAPI } from '@/api/search'
import { Button } from '@/components/ui/button'
import {
  ModalRoot,
  ModalContent,
  ModalTitle,
  ModalDescription,
} from '@/components/ui/modal-primitives'
import { ROUTES } from '@/constants'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { copyToClipboard } from '@/lib/utils'
import type { SearchApp } from '@/types/search'

export function SearchShareDialog({
  app,
  onClose,
}: {
  app: SearchApp
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [link, setLink] = useState('')
  const [status, setStatus] = useState('')
  const [trigger] = useState(() =>
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  )
  const action = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    retry: false,
    mutationFn: async (operation: 'create' | 'revoke' | 'copy') => {
      setStatus('')
      if (operation === 'copy') {
        await copyToClipboard(link)
        setStatus(t('searchPage.workspace.shared'))
        return
      }
      setLink('')
      if (operation === 'revoke') {
        await searchAPI.revokeShare(app.id)
        setStatus(t('searchPage.sharing.revoked'))
        return
      }
      const beta = await searchAPI.createShare(app.id)
      const fragment = new URLSearchParams({ shared_id: app.id, auth: beta })
      setLink(`${window.location.origin}${ROUTES.SEARCH_SHARE}#${fragment}`)
      setStatus(t('searchPage.sharing.created'))
    },
  })
  const busy = action.isPending
  return (
    <ModalRoot
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <ModalContent
        className="max-w-md space-y-space-base p-space-lg"
        returnFocus={trigger}
        aria-busy={busy}
      >
        <ModalTitle className="text-lg font-semibold text-fg">
          {t('searchPage.workspace.share')}
        </ModalTitle>
        <ModalDescription className="text-sm leading-relaxed break-words text-fg-muted">
          {t('searchPage.sharing.description', { name: app.name })}
        </ModalDescription>
        <p
          role="status"
          className={
            action.isError ? 'text-sm text-danger-fg' : 'text-sm text-fg'
          }
        >
          {action.isError
            ? action.variables === 'copy'
              ? t('searchPage.workspace.copyFailed')
              : t('searchPage.sharing.failed')
            : busy
              ? t('common.loading')
              : status}
        </p>
        <div className="flex flex-wrap items-center justify-end gap-space-sm">
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => action.mutate('revoke')}
          >
            <Link2Off aria-hidden="true" className="size-icon-sm" />
            {t('searchPage.sharing.revoke')}
          </Button>
          {link ? (
            <Button disabled={busy} onClick={() => action.mutate('copy')}>
              <Copy aria-hidden="true" className="size-icon-sm" />
              {t('searchPage.sharing.copy')}
            </Button>
          ) : (
            <Button disabled={busy} onClick={() => action.mutate('create')}>
              <Link2 aria-hidden="true" className="size-icon-sm" />
              {t('searchPage.sharing.create')}
            </Button>
          )}
        </div>
      </ModalContent>
    </ModalRoot>
  )
}
