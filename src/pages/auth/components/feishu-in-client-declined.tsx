import { useTranslation } from 'react-i18next'
import type { FeishuDomain } from '@/api/web-login'
import { Button } from '@/components/ui/button'
import type { FeishuAccessError } from '../feishu/in-client'
import { ConversationActions, ConversationHeading } from './conversation-frame'
import { FeishuButton } from './feishu-button'

/** The way out next to the authorize page: where the user came from. */
export type InClientExit = 'use-email' | 'back-to-sign-in' | 'back-to-settings'

interface FeishuInClientDeclinedProps {
  domain: FeishuDomain
  failure: Pick<FeishuAccessError, 'kind' | 'errno' | 'reason'>
  exit: InClientExit
  /** Feishu's authorize page is on its way. */
  authorizing: boolean
  onAuthorize: () => void
  onExit: () => void
}

/**
 * Signing in through the Feishu client did not happen: the user turned down
 * the client's dialog, or the client never answered it. Offers Feishu's
 * authorize page instead, or the way the user came, with the client's answer
 * for whoever has to look into it.
 */
export function FeishuInClientDeclined({
  domain,
  failure,
  exit,
  authorizing,
  onAuthorize,
  onExit,
}: FeishuInClientDeclinedProps) {
  const { t } = useTranslation()
  const provider = t(`auth.feishu.provider.${domain}`)
  const noAnswer = failure.kind === 'timed-out'
  const exitLabel =
    exit === 'use-email'
      ? t('auth.feishu.inClient.useEmail')
      : t(`auth.feishu.actions.${exit}`)

  return (
    <div
      className="flex w-full flex-col items-center gap-space-lg"
      data-feishu-in-client="declined"
    >
      <ConversationHeading
        title={
          noAnswer
            ? t('auth.feishu.inClient.noAnswerTitle', { provider })
            : t('auth.feishu.inClient.declinedTitle')
        }
        description={
          noAnswer
            ? t('auth.feishu.inClient.noAnswerDescription', { provider })
            : t('auth.feishu.inClient.declinedDescription', { provider })
        }
      />
      <ConversationActions>
        <FeishuButton domain={domain} busy={authorizing} onClick={onAuthorize}>
          {t('auth.feishu.inClient.authorize', { provider })}
        </FeishuButton>
        <Button
          size="lg"
          variant="outline"
          disabled={authorizing}
          onClick={onExit}
        >
          {exitLabel}
        </Button>
      </ConversationActions>
      <details className="w-full max-w-sm rounded-radius-lg border border-line-subtle px-space-base py-space-sm">
        <summary className="cursor-pointer text-xs font-medium text-fg-muted">
          {t('auth.feishu.inClient.details')}
        </summary>
        <div className="mt-space-xs space-y-space-2xs font-mono text-xs text-fg-muted">
          <p>
            {failure.errno === null
              ? t('auth.feishu.inClient.noErrno')
              : t('auth.feishu.inClient.errno', { errno: failure.errno })}
          </p>
          <p>{t('auth.feishu.inClient.reason', { reason: failure.reason })}</p>
        </div>
      </details>
    </div>
  )
}
