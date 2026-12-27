import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuthStore } from '@/stores/auth'
import { useResolvedAppearance } from '@/themes'
import { CreateAccessToken } from './create-access-token'
import { RefreshToken } from './developer-details'
import { ShareSettings, type ShareSettingsProps } from './share-settings'
import './share-embed-dialog.css'

interface ShareEmbedDialogProps extends ShareSettingsProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** A link only works with an access token of the agent's owner. */
  ownerId?: string
  tokenLoading?: boolean
  tokenError?: boolean
}

/** Hands the agent on: as a link, or as a part of somebody's website. */
export function ShareEmbedDialog({
  open,
  onOpenChange,
  ownerId,
  tokenLoading,
  tokenError,
  ...settings
}: ShareEmbedDialogProps) {
  const { t } = useTranslation()
  const userId = useAuthStore((state) => state.user?.id)
  // Without it the dialog takes the theme of the preview once that has focus.
  const { resolvedMode } = useResolvedAppearance()
  const { betaToken, onRefreshToken } = settings

  const foreign = !!ownerId && !!userId && ownerId !== userId
  const wide = !foreign && (!!betaToken || tokenLoading)

  let content
  if (foreign)
    content = (
      <Notice
        title={t('agent.shareEmbed.notOwner')}
        description={t('agent.shareEmbed.notOwnerDescription')}
      />
    )
  else if (betaToken) content = <ShareSettings {...settings} />
  else if (tokenLoading)
    content = (
      <DialogBody aria-busy className="space-y-space-lg pb-space-xl">
        <Skeleton className="h-9" />
        <Skeleton className="h-20" />
        <Skeleton className="h-52" />
      </DialogBody>
    )
  else if (tokenError)
    content = (
      <Notice
        title={t('agent.shareEmbed.tokenUnread')}
        description={t('agent.shareEmbed.tokenUnreadDescription')}
      >
        <RefreshToken onRefresh={onRefreshToken}>
          {t('common.retry')}
        </RefreshToken>
      </Notice>
    )
  else
    content = (
      <Notice
        title={t('agent.shareEmbed.noToken')}
        description={t('agent.shareEmbed.noTokenDescription')}
      >
        <CreateAccessToken />
      </Notice>
    )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size={wide ? 'xl' : 'md'} theme={resolvedMode}>
        <DialogHeader>
          <DialogTitle>{t('agent.shareEmbed.title')}</DialogTitle>
          <DialogDescription>
            {t('agent.shareEmbed.description')}
          </DialogDescription>
        </DialogHeader>
        {content}
      </DialogContent>
    </Dialog>
  )
}

function Notice({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children?: ReactNode
}) {
  return (
    <DialogBody className="space-y-space-md pt-space-2xs pb-space-xl">
      <div className="space-y-space-xs">
        <h3 className="text-base font-medium">{title}</h3>
        <p className="text-sm leading-relaxed text-fg-muted">{description}</p>
      </div>
      {children}
    </DialogBody>
  )
}
