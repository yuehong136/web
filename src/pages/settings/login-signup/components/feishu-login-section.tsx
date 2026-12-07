import React from 'react'
import { Copy, Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AdminFeishuLogin, FeishuLoginField } from '@/api/admin'
import { SettingRow, SettingSection } from '@/components/patterns/setting-row'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Switch } from '@/components/ui/switch'
import { ROUTES } from '@/constants'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'
import { SETTINGS_CARD } from '@/pages/settings/components/settings-card'
import {
  isLocked,
  suggestedRedirectUri,
  type FeishuDraft,
} from '../feishu-draft'

interface FeishuLoginSectionProps {
  saved: AdminFeishuLogin
  draft: FeishuDraft
  onChange: (patch: Partial<FeishuDraft>) => void
}

/** A field the deployment config sets: shown, never edited here. */
export const DeploymentBadge = () => {
  const { t } = useTranslation()
  return (
    <Badge variant="outline" className="gap-space-2xs">
      <Lock aria-hidden="true" className="size-3" />
      {t('settings.loginSignup.deploymentLocked')}
    </Badge>
  )
}

const Status = ({ saved }: { saved: AdminFeishuLogin }) => {
  const { t } = useTranslation()
  if (saved.ready)
    return <Badge tone="success">{t('settings.loginSignup.feishu.ready')}</Badge>
  if (saved.enabled)
    return <Badge tone="warning">{t('settings.loginSignup.feishu.notReady')}</Badge>
  return <Badge>{t('settings.loginSignup.feishu.off')}</Badge>
}

/**
 * The basic Feishu sign-in: switch, region, App ID and Secret, redirect URI.
 * Fields the deployment config sets are read-only with a badge; the secret
 * is write-only.
 */
export function FeishuLoginSection({
  saved,
  draft,
  onChange,
}: FeishuLoginSectionProps) {
  const { t } = useTranslation()
  const ids = {
    enabled: React.useId(),
    appId: React.useId(),
    secret: React.useId(),
    redirect: React.useId(),
  }
  const [replacing, setReplacing] = React.useState(false)
  const { copiedStates, copyWithFeedback } = useCopyFeedback()
  const locked = (field: FeishuLoginField) => isLocked(saved, field)
  const provider = t(`settings.loginMethods.provider.${draft.domain}`)
  const suggested = suggestedRedirectUri(
    window.location.origin,
    ROUTES.FEISHU_CALLBACK,
  )

  const secretControl = () => {
    if (locked('app_secret')) return <DeploymentBadge />
    if (saved.app_secret_set && !replacing && !saved.app_secret_unreadable)
      return draft.clearSecret ? (
        <>
          <span className="text-sm text-warning-fg">
            {t('settings.loginSignup.feishu.secretWillClear')}
          </span>
          <Button size="sm" variant="ghost" onClick={() => onChange({ clearSecret: false })}>
            {t('settings.loginSignup.feishu.undo')}
          </Button>
        </>
      ) : (
        <>
          <Badge tone="success" variant="outline">
            {t('settings.loginSignup.feishu.secretSaved')}
          </Badge>
          <Button size="sm" variant="outline" onClick={() => setReplacing(true)}>
            {t('settings.loginSignup.feishu.replaceSecret')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onChange({ clearSecret: true })}>
            {t('settings.loginSignup.feishu.clearSecret')}
          </Button>
        </>
      )
    return (
      <>
        <Input
          id={ids.secret}
          type="password"
          autoComplete="new-password"
          className="w-60"
          disabled={!saved.secret_storage_available}
          value={draft.newSecret}
          onChange={(event) => onChange({ newSecret: event.target.value })}
        />
        {replacing ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setReplacing(false)
              onChange({ newSecret: '' })
            }}
          >
            {t('common.cancel')}
          </Button>
        ) : null}
      </>
    )
  }

  const secretHint = () => {
    if (locked('app_secret')) return { text: t('settings.loginSignup.deploymentHint') }
    if (saved.app_secret_unreadable)
      return { text: t('settings.loginSignup.feishu.secretUnreadable'), tone: 'error' as const }
    if (!saved.secret_storage_available)
      return { text: t('settings.loginSignup.feishu.secretNoKey'), tone: 'warning' as const }
    return { text: t('settings.loginSignup.feishu.secretHint') }
  }
  const hint = secretHint()

  return (
    <SettingSection
      title={provider}
      description={t('settings.loginSignup.feishu.description')}
      actions={<Status saved={saved} />}
      className={SETTINGS_CARD}
    >
      <SettingRow
        leading={<ProviderLogo provider={draft.domain} />}
        htmlFor={ids.enabled}
        label={t('settings.loginSignup.feishu.enabled', { provider })}
        description={t('settings.loginSignup.feishu.enabledHint', { provider })}
      >
        {locked('enabled') ? <DeploymentBadge /> : null}
        <Switch
          id={ids.enabled}
          checked={draft.enabled}
          disabled={locked('enabled')}
          onCheckedChange={(enabled) => onChange({ enabled })}
        />
      </SettingRow>
      <SettingRow
        label={t('settings.loginSignup.feishu.region')}
        description={
          locked('domain') ? t('settings.loginSignup.deploymentHint') : undefined
        }
      >
        {locked('domain') ? <DeploymentBadge /> : null}
        <SegmentedControl
          aria-label={t('settings.loginSignup.feishu.region')}
          size="sm"
          value={draft.domain}
          disabled={locked('domain')}
          onValueChange={(domain) => onChange({ domain })}
          options={[
            { value: 'feishu', label: t('settings.loginMethods.provider.feishu') },
            { value: 'lark', label: t('settings.loginMethods.provider.lark') },
          ]}
        />
      </SettingRow>
      <SettingRow
        htmlFor={ids.appId}
        label={t('settings.loginSignup.feishu.appId')}
        description={
          locked('app_id')
            ? t('settings.loginSignup.deploymentHint')
            : t('settings.loginSignup.feishu.appIdHint', { provider })
        }
      >
        {locked('app_id') ? <DeploymentBadge /> : null}
        <Input
          id={ids.appId}
          className="w-60"
          autoComplete="off"
          spellCheck={false}
          disabled={locked('app_id')}
          value={draft.appId}
          onChange={(event) => onChange({ appId: event.target.value })}
        />
      </SettingRow>
      <SettingRow
        htmlFor={ids.secret}
        label={t('settings.loginSignup.feishu.appSecret')}
        description={hint.text}
        tone={hint.tone}
      >
        {secretControl()}
      </SettingRow>
      <SettingRow
        htmlFor={ids.redirect}
        label={t('settings.loginSignup.feishu.redirectUri')}
        description={
          locked('redirect_uri')
            ? t('settings.loginSignup.deploymentHint')
            : t('settings.loginSignup.feishu.redirectUriHint', { provider })
        }
      >
        {locked('redirect_uri') ? <DeploymentBadge /> : null}
        <Input
          id={ids.redirect}
          className="w-72"
          spellCheck={false}
          placeholder={suggested}
          disabled={locked('redirect_uri')}
          value={draft.redirectUri}
          onChange={(event) => onChange({ redirectUri: event.target.value })}
        />
        {!draft.redirectUri && !locked('redirect_uri') ? (
          <Button size="sm" variant="outline" onClick={() => onChange({ redirectUri: suggested })}>
            {t('settings.loginSignup.feishu.useSuggested')}
          </Button>
        ) : (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={
              copiedStates.redirect
                ? t('settings.loginSignup.feishu.copied')
                : t('settings.loginSignup.feishu.copyRedirectUri')
            }
            onClick={() => void copyWithFeedback(draft.redirectUri, 'redirect')}
          >
            <Copy aria-hidden="true" />
          </Button>
        )}
      </SettingRow>
      <p className="border-t border-line-subtle py-space-sm text-xs text-fg-muted">
        {t('settings.loginSignup.feishu.scopes', { provider })}
      </p>
    </SettingSection>
  )
}
