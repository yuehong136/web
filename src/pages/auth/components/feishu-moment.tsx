import { Check, Clock3, KeyRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { FeishuDomain, FeishuResult } from '@/api/web-login'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { Button } from '@/components/ui/button'
import type { FeishuAction, FeishuView } from '../feishu/feishu-view'
import { ConversationActions, ConversationHeading } from './conversation-frame'
import { FeishuButton } from './feishu-button'
import { FeishuMark } from './feishu-mark'

interface FeishuMomentProps {
  view: FeishuView
  result: FeishuResult
  domain: FeishuDomain
  /** The action whose request is running. */
  pending: FeishuAction | null
  copied: boolean
  onAction: (action: FeishuAction) => void
}

/** Moments where an administrator needs to know who asked, from which organisation. */
const APPLICANT_MOMENTS = new Set<FeishuView['moment']>([
  'tenant-not-allowed',
  'closed',
  'link-required',
  'not-provisioned',
  'not-a-member',
])

const Row = ({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: React.ReactNode
}) => (
  <li className="flex items-center gap-space-sm px-space-base py-space-sm">
    {icon}
    <span className="text-sm text-fg">{label}</span>
    <span className="ms-auto min-w-0 truncate text-sm text-fg-muted">
      {value}
    </span>
  </li>
)

/**
 * One moment after Feishu: the sentence that says where things stand, the
 * facts that sentence relies on (who, which organisation) and the next steps.
 */
export function FeishuMoment({
  view,
  result,
  domain,
  pending,
  copied,
  onAction,
}: FeishuMomentProps) {
  const { t } = useTranslation()
  const provider = t(`auth.feishu.provider.${domain}`)
  const brand = t('layout.brandName')
  const name =
    result.profile?.name ||
    result.user?.nickname ||
    t('auth.feishu.fallbackName')
  const values = { provider, brand, name }
  const { moment, actions } = view

  const facts = () => {
    if (APPLICANT_MOMENTS.has(moment))
      return (
        <ul className="w-full max-w-sm divide-y divide-line-subtle rounded-radius-lg border border-line-subtle bg-surface">
          <Row
            icon={
              <EntityAvatar
                size="xs"
                shape="circle"
                name={name}
                src={result.profile?.avatar_url}
                tone="neutral"
              />
            }
            label={t('auth.feishu.info.applicant')}
            value={name}
          />
          {result.profile?.tenant_key ? (
            <Row
              icon={<FeishuMark size="sm" />}
              label={t('auth.feishu.info.organization', { provider })}
              value={
                <code className="font-mono text-xs">
                  {result.profile.tenant_key}
                </code>
              }
            />
          ) : null}
        </ul>
      )
    if (moment === 'pending')
      return (
        <div className="flex w-full max-w-sm items-center gap-space-sm rounded-radius-lg border border-line-subtle bg-surface px-space-base py-space-sm">
          <Clock3 aria-hidden="true" className="size-icon-sm text-warning-fg" />
          <span className="text-sm text-fg">
            {t('auth.feishu.info.awaiting')}
          </span>
          <span className="ms-auto min-w-0 truncate text-xs text-fg-muted">
            {name} · {provider}
          </span>
        </div>
      )
    if (moment === 'linked' && result.user)
      return (
        <ul className="w-full max-w-sm divide-y divide-line-subtle rounded-radius-lg border border-line-subtle bg-surface">
          <Row
            icon={<FeishuMark size="sm" />}
            label={provider}
            value={
              <span className="inline-flex items-center gap-space-2xs">
                <Check
                  aria-hidden="true"
                  className="size-icon-sm text-success-fg"
                />
                {name}
              </span>
            }
          />
          {result.user.email ? (
            <Row
              icon={
                <KeyRound
                  aria-hidden="true"
                  className="size-icon-sm text-fg-muted"
                />
              }
              label={t('auth.login.password')}
              value={result.user.email}
            />
          ) : null}
        </ul>
      )
    return null
  }

  return (
    <div
      className="flex w-full flex-col items-center gap-space-lg"
      data-feishu-moment={moment}
    >
      <ConversationHeading
        title={t(`auth.feishu.moments.${moment}.title`, values)}
        description={t(`auth.feishu.moments.${moment}.description`, values)}
      />
      {facts()}
      {actions.length ? (
        <ConversationActions>
          {actions.map((action, index) => {
            const label =
              action === 'copy-request' && copied
                ? t('auth.feishu.actions.copied')
                : t(`auth.feishu.actions.${action}`, values)
            if (action === 'retry-feishu')
              return (
                <FeishuButton
                  key={action}
                  domain={domain}
                  variant={index === 0 ? 'default' : 'outline'}
                  busy={pending === action}
                  disabled={pending !== null}
                  onClick={() => onAction(action)}
                >
                  {label}
                </FeishuButton>
              )
            return (
              <Button
                key={action}
                size="lg"
                variant={index === 0 ? 'default' : 'outline'}
                loading={pending === action}
                disabled={pending !== null}
                onClick={() => onAction(action)}
              >
                {label}
              </Button>
            )
          })}
        </ConversationActions>
      ) : null}
    </div>
  )
}
