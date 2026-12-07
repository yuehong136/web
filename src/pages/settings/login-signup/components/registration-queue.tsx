import React from 'react'
import { useTranslation } from 'react-i18next'
import type { RegistrationRequest } from '@/api/admin'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { SettingRow, SettingSection } from '@/components/patterns/setting-row'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { toast } from '@/lib/toast'
import { formatDate } from '@/lib/utils'
import { SETTINGS_CARD } from '@/pages/settings/components/settings-card'
import {
  REGISTRATION_PAGE_SIZE,
  useRegistrationRequests,
  useReviewRegistrationRequest,
  type RegistrationDecision,
} from '../../admin/hooks/use-admin-login-settings'

/** The admin service answers a refused review with the reason as message. */
const REVIEW_FAILURES = ['already_decided', 'identity_in_use', 'not_found'] as const
type ReviewFailure = (typeof REVIEW_FAILURES)[number]

const reviewFailure = (error: unknown): ReviewFailure | null => {
  const message = error instanceof Error ? error.message : ''
  return REVIEW_FAILURES.find((reason) => reason === message) ?? null
}

/** Feishu accounts waiting for an administrator, oldest first. */
export function RegistrationQueue() {
  const { t } = useTranslation()
  const [page, setPage] = React.useState(1)
  const requests = useRegistrationRequests('pending', page)
  const review = useReviewRegistrationRequest()
  const [deciding, setDeciding] = React.useState<string | null>(null)
  const total = requests.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / REGISTRATION_PAGE_SIZE))

  const decide = (request: RegistrationRequest, decision: RegistrationDecision) => {
    const name = request.display_name || request.subject
    setDeciding(request.id)
    review.mutate(
      { id: request.id, decision },
      {
        onSuccess: () =>
          toast.success(t(`settings.loginSignup.requests.${decision}d`, { name })),
        onError: (error) => {
          const reason = reviewFailure(error)
          toast.error(
            reason
              ? t(`settings.loginSignup.requests.failures.${reason}`, { name })
              : t('settings.loginSignup.requests.failed'),
          )
        },
        onSettled: () => setDeciding(null),
      },
    )
  }

  const body = () => {
    if (requests.isPending)
      return (
        <p className="py-space-sm text-sm text-fg-muted">
          {t('settings.loginSignup.requests.loading')}
        </p>
      )
    if (requests.isError)
      return (
        <div className="flex items-center gap-space-sm py-space-sm">
          <p className="flex-1 text-sm text-danger-fg">
            {t('settings.loginSignup.requests.loadFailed')}
          </p>
          <Button size="sm" variant="outline" onClick={() => void requests.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      )
    if (requests.data.items.length === 0)
      return (
        <p className="py-space-sm text-sm text-fg-muted">
          {t('settings.loginSignup.requests.empty')}
        </p>
      )
    return requests.data.items.map((request) => {
      const name = request.display_name || request.subject
      const provider = t(
        `settings.loginMethods.provider.${request.provider === 'lark' ? 'lark' : 'feishu'}`,
      )
      const busy = deciding === request.id
      return (
        <SettingRow
          key={request.id}
          leading={
            <EntityAvatar
              size="md"
              shape="circle"
              name={name}
              src={request.avatar_url}
              seed={request.subject}
            />
          }
          label={name}
          description={[
            provider,
            request.tenant_key
              ? t('settings.loginMethods.organization', { org: request.tenant_key })
              : null,
            request.requested_at ? formatDate(request.requested_at) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        >
          <Button
            size="sm"
            loading={busy && review.variables?.decision === 'approve'}
            disabled={deciding !== null}
            onClick={() => decide(request, 'approve')}
          >
            {t('settings.loginSignup.requests.approve')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            loading={busy && review.variables?.decision === 'reject'}
            disabled={deciding !== null}
            onClick={() => decide(request, 'reject')}
          >
            {t('settings.loginSignup.requests.reject')}
          </Button>
        </SettingRow>
      )
    })
  }

  return (
    <SettingSection
      title={
        <span className="inline-flex items-center gap-space-xs">
          {t('settings.loginSignup.requests.title')}
          {total > 0 ? <Badge tone="accent">{total}</Badge> : null}
        </span>
      }
      description={t('settings.loginSignup.requests.description')}
      className={SETTINGS_CARD}
    >
      {body()}
      {pages > 1 ? (
        <div className="flex items-center justify-end gap-space-sm border-t border-line-subtle py-space-sm text-xs text-fg-muted">
          {t('settings.loginSignup.requests.page', { page, pages })}
          <Button
            size="sm"
            variant="ghost"
            disabled={page <= 1}
            onClick={() => setPage((current) => current - 1)}
          >
            {t('settings.loginSignup.requests.previous')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={page >= pages}
            onClick={() => setPage((current) => current + 1)}
          >
            {t('settings.loginSignup.requests.next')}
          </Button>
        </div>
      ) : null}
    </SettingSection>
  )
}
