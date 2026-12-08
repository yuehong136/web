import React from 'react'
import { useTranslation } from 'react-i18next'
import type { EnterpriseConnection } from '@/api/admin'
import { SettingRow, SettingSection } from '@/components/patterns/setting-row'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/lib/toast'
import { SETTINGS_CARD } from '@/pages/settings/components/settings-card'
import {
  useEnterpriseConnections,
  useSetEnterpriseWebLogin,
} from '../../admin/hooks/use-admin-login-settings'

/** The admin service answers a refused change with the reason as message. */
const FAILURES = ['other_app', 'not_found'] as const
type Failure = (typeof FAILURES)[number]

const failureOf = (error: unknown): Failure | null => {
  const message = error instanceof Error ? error.message : ''
  return FAILURES.find((reason) => reason === message) ?? null
}

/**
 * Which Feishu enterprise connections handle web sign-in for their
 * organisation (EIM-ADR-29 point 5). Only a connection of the sign-in app
 * itself can: an `open_id` means nothing outside the app that issued it.
 * Turning one off is always possible.
 */
export function EnterpriseConnections() {
  const { t } = useTranslation()
  const connections = useEnterpriseConnections()
  const update = useSetEnterpriseWebLogin()
  const provider = t('settings.loginMethods.provider.feishu')

  const organisation = (connection: EnterpriseConnection) =>
    connection.organisation || t('settings.loginSignup.enterprise.unnamed')

  const toggle = (connection: EnterpriseConnection, enabled: boolean) => {
    const org = organisation(connection)
    update.mutate(
      { id: connection.id, enabled },
      {
        onSuccess: () =>
          toast.success(
            t(`settings.loginSignup.enterprise.${enabled ? 'enabled' : 'disabled'}`, {
              org,
            }),
          ),
        onError: (error) => {
          const reason = failureOf(error)
          toast.error(
            reason
              ? t(`settings.loginSignup.enterprise.failures.${reason}`, { org })
              : t('settings.loginSignup.enterprise.failed'),
          )
        },
      },
    )
  }

  const row = (connection: EnterpriseConnection) => {
    const org = organisation(connection)
    const busy = update.isPending && update.variables?.id === connection.id
    const healthy = connection.health === 'healthy'
    const facts = [
      t(
        `settings.loginSignup.enterprise.modes.${connection.provisioning_mode ?? 'none'}`,
      ),
      connection.channels.length
        ? t('settings.loginSignup.enterprise.channels', {
            channels: connection.channels.join('、'),
          })
        : t('settings.loginSignup.enterprise.noChannels'),
    ].join(' · ')
    // Say why the switch cannot be turned on; an unhealthy connection in use refuses sign-in.
    const note = connection.unusable
      ? t(`settings.loginSignup.enterprise.unusable.${connection.unusable}`, {
          provider,
        })
      : connection.web_login_enabled && !healthy
        ? t('settings.loginSignup.enterprise.unhealthy')
        : null
    return (
      <SettingRow
        key={connection.id}
        htmlFor={`enterprise-connection-${connection.id}`}
        leading={<ProviderLogo provider="feishu" />}
        label={
          <span className="inline-flex items-center gap-space-xs">
            {org}
            <Badge tone={healthy ? 'success' : 'warning'}>
              {t(`settings.loginSignup.enterprise.health.${connection.health}`)}
            </Badge>
          </span>
        }
        description={
          note ? (
            <>
              {facts}
              <br />
              {note}
            </>
          ) : (
            facts
          )
        }
        // A note on a connection in use means its organisation cannot sign in as intended.
        tone={note && connection.web_login_enabled ? 'warning' : 'default'}
      >
        <Switch
          id={`enterprise-connection-${connection.id}`}
          aria-label={t('settings.loginSignup.enterprise.toggle', { org })}
          checked={connection.web_login_enabled}
          // Turning off is always allowed; on needs the sign-in app's own connection.
          disabled={busy || (!connection.web_login_enabled && connection.unusable !== null)}
          onCheckedChange={(enabled) => toggle(connection, enabled)}
        />
      </SettingRow>
    )
  }

  const body = () => {
    if (connections.isPending)
      return (
        <p className="py-space-sm text-sm text-fg-muted">
          {t('settings.loginSignup.enterprise.loading')}
        </p>
      )
    if (connections.isError)
      return (
        <div className="flex items-center gap-space-sm py-space-sm">
          <p className="flex-1 text-sm text-danger-fg">
            {t('settings.loginSignup.enterprise.loadFailed')}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void connections.refetch()}
          >
            {t('common.retry')}
          </Button>
        </div>
      )
    if (connections.data.length === 0)
      return (
        <p className="py-space-sm text-sm text-fg-muted">
          {t('settings.loginSignup.enterprise.empty', { provider })}
        </p>
      )
    return connections.data.map(row)
  }

  return (
    <SettingSection
      title={t('settings.loginSignup.enterprise.title')}
      description={t('settings.loginSignup.enterprise.description', { provider })}
      className={SETTINGS_CARD}
    >
      {body()}
    </SettingSection>
  )
}
