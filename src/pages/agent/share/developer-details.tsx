import { useId, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Check, Copy, RefreshCw } from 'lucide-react'
import { useCopied } from '@/components/patterns/link-field'
import { Button } from '@/components/ui/button'
import { CollapsibleSection } from '@/components/ui/collapsible-section'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/** What only somebody who writes code around the link has a use for. */
export function DeveloperDetails({
  agentId,
  userId,
  onUserIdChange,
  onRefreshToken,
}: {
  agentId: string
  userId: string
  onUserIdChange: (userId: string) => void
  onRefreshToken: () => unknown
}) {
  const { t } = useTranslation()
  const id = useId()
  const { copied, copy } = useCopied(agentId)
  return (
    <CollapsibleSection
      title={t('agent.shareEmbed.forDevelopers')}
      contentClassName="share-developer"
    >
      <div className="space-y-space-xs">
        <Label htmlFor={`${id}-agent`}>{t('agent.shareEmbed.agentId')}</Label>
        <div className="flex gap-space-xs">
          <div className="min-w-0 flex-1">
            <Input
              id={`${id}-agent`}
              readOnly
              value={agentId}
              className="bg-sunken text-fg-muted"
              onFocus={(event) => event.target.select()}
            />
          </div>
          <Button
            variant="outline"
            size="icon"
            aria-label={t('agent.shareEmbed.copyAgentId')}
            title={t('agent.shareEmbed.copyAgentId')}
            onClick={copy}
          >
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          </Button>
          <span aria-live="polite" className="sr-only">
            {copied ? t('common.copied') : ''}
          </span>
        </div>
      </div>
      <div className="space-y-space-xs">
        <Label htmlFor={`${id}-user`}>
          {t('agent.shareEmbed.externalUserId')}
        </Label>
        <Input
          id={`${id}-user`}
          value={userId}
          aria-describedby={`${id}-user-hint`}
          onChange={(event) => onUserIdChange(event.target.value)}
        />
        <p id={`${id}-user-hint`} className="share-hint">
          {t('agent.shareEmbed.externalUserIdHint')}
        </p>
      </div>
      <div className="share-option">
        <p className="share-hint">{t('agent.shareEmbed.refreshTokenHint')}</p>
        <RefreshToken onRefresh={onRefreshToken}>
          {t('agent.shareEmbed.refreshToken')}
        </RefreshToken>
      </div>
    </CollapsibleSection>
  )
}

/** Reads the access token again, here or where it could not be read. */
export function RefreshToken({
  onRefresh,
  children,
}: {
  onRefresh: () => unknown
  children: ReactNode
}) {
  const refresh = useMutation({ mutationFn: async () => onRefresh() })
  return (
    <Button
      variant="outline"
      size="sm"
      className="shrink-0"
      loading={refresh.isPending}
      onClick={() => refresh.mutate()}
    >
      {!refresh.isPending && <RefreshCw aria-hidden />}
      {children}
    </Button>
  )
}
