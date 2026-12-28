import React from 'react'
import { KeyRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router'
import { toast } from '@/lib/toast'
import type { LoginIdentity } from '@/api/web-login'
import { SettingsTemplate } from '@/components/page-templates/settings-template'
import {
  AppScene,
  PageErrorState,
  PageLoadingState,
  SettingRow,
  SettingSection,
} from '@/components/patterns'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ROUTES } from '@/constants'
import {
  isLastSignInMethod,
  isManagedByOrganisation,
  useLoginIdentities,
  useLoginOptions,
  useUnlinkIdentity,
} from '@/hooks/use-web-login-request'
import { formatDate } from '@/lib/utils'
import { forgetFeishuAccount } from '@/pages/auth/feishu/flow-storage'
import { canSignInInClient } from '@/pages/auth/feishu/in-client'
import { startFeishuFlow } from '@/pages/auth/feishu/start-feishu'
import { SETTINGS_CARD } from '@/pages/settings/components/settings-card'
import { useAuthStore } from '@/stores/auth'

const PasswordMark = () => (
  <span className="inline-flex size-7 items-center justify-center rounded-radius-md bg-sunken text-fg-muted ring-1 ring-line-subtle ring-inset">
    <KeyRound aria-hidden="true" className="size-icon-sm" />
  </span>
)

/**
 * Account › Sign-in methods: the ways this account signs in, linking Feishu
 * and unlinking it again. The backend refuses to remove the last method;
 * the page says so before asking.
 */
export const LoginMethodsPage: React.FC = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const email = useAuthStore((state) => state.user?.email)
  const identities = useLoginIdentities()
  const loginOptions = useLoginOptions()
  const unlink = useUnlinkIdentity()
  const [confirming, setConfirming] = React.useState<LoginIdentity | null>(null)
  const [unlinkError, setUnlinkError] = React.useState<string | null>(null)
  const [linking, setLinking] = React.useState(false)
  const brand = t('layout.brandName')
  const providerName = (provider: string) =>
    t(
      `settings.loginMethods.provider.${provider === 'lark' ? 'lark' : 'feishu'}`,
    )

  // The callback page lands here after a link; say it worked, once.
  React.useEffect(() => {
    const state = location.state as { feishuLinked?: unknown } | null
    if (!state?.feishuLinked) return
    toast.success(
      t('settings.loginMethods.linkedNotice', {
        provider: providerName('feishu'),
      }),
    )
    navigate(location.pathname, { replace: true, state: null })
    // Runs once per landing; the replace clears the flag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state])

  if (identities.isPending)
    return (
      <PageLoadingState
        scene={AppScene.CONSOLE}
        title={t('settings.loginMethods.loading')}
      />
    )
  if (identities.isError)
    return (
      <PageErrorState
        scene={AppScene.CONSOLE}
        title={t('settings.loginMethods.loadFailed')}
        description={t('settings.loginMethods.loadFailedDescription')}
        retryLabel={t('common.retry')}
        onRetry={() => void identities.refetch()}
      />
    )

  const { password, feishu_available: feishuAvailable } = identities.data
  const linked = identities.data.identities
  const onlyMethod = !password && linked.length === 1

  const startLink = async () => {
    setLinking(true)
    try {
      // Inside the Feishu client the client vouches for the account to link.
      const started = await startFeishuFlow(
        'link',
        ROUTES.SETTINGS_LOGIN_METHODS,
        {
          inClient: canSignInInClient(loginOptions.data),
        },
      )
      if (started.started) return
      toast.error(
        t('settings.loginMethods.linkUnavailable', {
          provider: providerName('feishu'),
        }),
      )
    } catch {
      toast.error(t('settings.loginMethods.linkFailed'))
    }
    setLinking(false)
  }

  const confirmUnlink = () => {
    if (!confirming) return
    const provider = providerName(confirming.provider)
    unlink.mutate(confirming.id, {
      onSuccess: () => {
        forgetFeishuAccount()
        setConfirming(null)
        toast.success(t('settings.loginMethods.unlinked', { provider }))
      },
      onError: (error) =>
        setUnlinkError(
          isLastSignInMethod(error)
            ? t('settings.loginMethods.unlinkLast')
            : isManagedByOrganisation(error)
              ? t('settings.loginMethods.unlinkManaged')
              : t('settings.loginMethods.unlinkFailed'),
        ),
    })
  }

  const identityDetail = (identity: LoginIdentity) => {
    const name = identity.display_name || providerName(identity.provider)
    const parts = [
      identity.last_login_at
        ? t('settings.loginMethods.lastUsed', {
            name,
            time: formatDate(identity.last_login_at),
          })
        : t('settings.loginMethods.linkedOn', {
            name,
            time: identity.linked_at ? formatDate(identity.linked_at) : '-',
          }),
    ]
    if (identity.tenant_key)
      parts.push(
        t('settings.loginMethods.organization', { org: identity.tenant_key }),
      )
    return parts.join(' · ')
  }

  return (
    <SettingsTemplate description={t('settings.loginMethods.description')}>
      <SettingSection
        title={t('settings.loginMethods.section')}
        className={SETTINGS_CARD}
      >
        {linked.map((identity) => {
          const hint = identity.managed
            ? t('settings.loginMethods.managedHint')
            : onlyMethod
              ? t('settings.loginMethods.onlyMethodHint')
              : null
          return (
            <SettingRow
              key={identity.id}
              leading={<ProviderLogo provider={identity.provider} />}
              label={
                <span className="inline-flex items-center gap-space-xs">
                  {t('settings.loginMethods.linked', {
                    provider: providerName(identity.provider),
                  })}
                  {identity.managed ? (
                    <Badge tone="neutral">
                      {t('settings.loginMethods.managed')}
                    </Badge>
                  ) : null}
                </span>
              }
              description={
                hint
                  ? `${identityDetail(identity)} · ${hint}`
                  : identityDetail(identity)
              }
            >
              {/* The organisation's connection would bring it straight back. */}
              {identity.managed ? null : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={onlyMethod}
                  title={
                    onlyMethod
                      ? t('settings.loginMethods.onlyMethod')
                      : undefined
                  }
                  onClick={() => {
                    setUnlinkError(null)
                    setConfirming(identity)
                  }}
                >
                  {t('settings.loginMethods.unlink')}
                </Button>
              )}
            </SettingRow>
          )
        })}
        {linked.length === 0 && feishuAvailable ? (
          <SettingRow
            leading={<ProviderLogo provider="feishu" />}
            label={providerName('feishu')}
            description={t('settings.loginMethods.notLinked')}
          >
            <Button
              variant="outline"
              size="sm"
              loading={linking}
              onClick={() => void startLink()}
            >
              {t('settings.loginMethods.link', {
                provider: providerName('feishu'),
              })}
            </Button>
          </SettingRow>
        ) : null}
        <SettingRow
          leading={<PasswordMark />}
          label={t('settings.loginMethods.password')}
          description={
            password ? email : t('settings.loginMethods.passwordNotSet')
          }
        >
          {password ? (
            <Button variant="outline" size="sm" asChild>
              <Link to={ROUTES.SETTINGS_PROFILE}>
                {t('settings.loginMethods.changePassword')}
              </Link>
            </Button>
          ) : null}
        </SettingRow>
      </SettingSection>
      {linked.length > 0 ? (
        <p className="mt-space-sm text-xs text-fg-muted">
          {t('settings.loginMethods.footnote', {
            provider: providerName(linked[0].provider),
            brand,
          })}
        </p>
      ) : null}
      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open && !unlink.isPending) setConfirming(null)
        }}
        variant="destructive"
        pending={unlink.isPending}
        title={t('settings.loginMethods.unlinkTitle', {
          provider: providerName(confirming?.provider ?? 'feishu'),
        })}
        description={t('settings.loginMethods.unlinkDescription', {
          provider: providerName(confirming?.provider ?? 'feishu'),
        })}
        confirmLabel={t('settings.loginMethods.unlink')}
        onConfirm={confirmUnlink}
      >
        {unlinkError ? (
          <p role="alert" className="text-sm text-danger-fg">
            {unlinkError}
          </p>
        ) : null}
      </ConfirmDialog>
    </SettingsTemplate>
  )
}
