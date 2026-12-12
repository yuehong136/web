import { useLayoutEffect, useState } from 'react'
import {
  CircleCheck,
  Loader2,
  QrCode,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ChannelPairingScope } from '@/api/channel'
import { Button } from '@/components/ui/button'
import {
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalRoot,
  ModalTitle,
  ModalTrigger,
} from '@/components/ui/modal-primitives'
import { STORAGE_KEYS } from '@/constants'
import { useChannelPairing } from '@/hooks/use-channel-pairing'
import { useAuthStore } from '@/stores/auth'

interface PairingProps {
  id: string
  scope: ChannelPairingScope
}

const PairingPanel = ({ id, scope }: PairingProps) => {
  const { t } = useTranslation()
  const { status, src, clearImage, refresh, refreshing } = useChannelPairing(
    id,
    scope,
  )
  const blocked = status === 'denied' || status === 'changed'
  const waiting =
    status === 'waiting' || status === 'connecting' || status === 'disconnected'
  return (
    <>
      <div className="flex flex-col items-center gap-space-base py-space-lg text-center">
        {src ? (
          <img
            className="aspect-square w-60 max-w-full rounded-radius-md border border-line-subtle"
            src={src}
            alt={t('channel.pairing.alt')}
            draggable={false}
            onError={clearImage}
          />
        ) : status === 'connected' ? (
          <CircleCheck className="size-10 text-success-fg" aria-hidden="true" />
        ) : waiting ? (
          <Loader2
            className="size-8 animate-spin text-fg-muted"
            aria-hidden="true"
          />
        ) : (
          <TriangleAlert
            className="size-8 text-warning-fg"
            aria-hidden="true"
          />
        )}
        <output className="text-sm font-medium text-fg">
          {t(`channel.pairing.states.${status}`)}
        </output>
        {src ? (
          <p className="text-xs text-fg-muted">
            {t('channel.pairing.private')}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap justify-end gap-space-sm">
        {!blocked && status !== 'connected' ? (
          <Button
            type="button"
            variant="outline"
            onClick={refresh}
            disabled={refreshing}
          >
            <RefreshCw aria-hidden="true" className="size-icon-sm" />
            {t('channel.pairing.refresh')}
          </Button>
        ) : null}
        <ModalClose render={<Button type="button" />}>
          {t('channel.pairing.close')}
        </ModalClose>
      </div>
    </>
  )
}

export const ChannelPairingDialog = ({
  id,
  scope,
  name,
  connected,
  disabled,
}: PairingProps & { name: string; connected: boolean; disabled: boolean }) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const authenticated = useAuthStore((s) => s.isAuthenticated)
  useLayoutEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const onVisibility = () => {
      if (document.hidden) close()
    }
    const onStorage = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key === STORAGE_KEYS.AUTH_TOKEN ||
        event.key === 'tenant_info'
      )
        close()
    }
    const unsubscribe = useAuthStore.subscribe((state, prev) => {
      if (
        state.token !== prev.token ||
        state.user?.id !== prev.user?.id ||
        state.tenant?.id !== prev.tenant?.id ||
        !state.isAuthenticated
      )
        close()
    })
    window.addEventListener('pagehide', close)
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      unsubscribe()
      window.removeEventListener('pagehide', close)
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [open])

  return (
    <ModalRoot open={open} onOpenChange={setOpen}>
      <ModalTrigger
        disabled={disabled || !authenticated}
        render={<Button type="button" size="sm" variant="outline" />}
      >
        <QrCode aria-hidden="true" className="size-icon-sm" />
        {t(connected ? 'channel.pairing.status' : 'channel.pairing.open')}
      </ModalTrigger>
      {open && authenticated ? (
        <ModalContent className="max-w-sm p-space-lg">
          <ModalTitle className="text-lg font-semibold text-fg">
            {t('channel.pairing.title')}
          </ModalTitle>
          <ModalDescription className="mt-space-xs text-sm wrap-anywhere text-fg-muted">
            {name}
          </ModalDescription>
          <PairingPanel id={id} scope={scope} />
        </ModalContent>
      ) : null}
    </ModalRoot>
  )
}
