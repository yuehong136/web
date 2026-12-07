import React from 'react'
import { useTranslation } from 'react-i18next'
import type { AdminFeishuLogin } from '@/api/admin'
import { SettingRow, SettingSection } from '@/components/patterns/setting-row'
import { Badge } from '@/components/ui/badge'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { TagEditor } from '@/components/ui/tag-editor'
import { SETTINGS_CARD } from '@/pages/settings/components/settings-card'
import { isLocked, normalizeTenantKeys, type FeishuDraft } from '../feishu-draft'
import { DeploymentBadge } from './feishu-login-section'

const MODES = ['closed', 'approval', 'open'] as const

/** What happens when a Feishu account comes for the first time. */
export function NewUserSection({
  saved,
  draft,
  onChange,
}: {
  saved: AdminFeishuLogin
  draft: FeishuDraft
  onChange: (patch: Partial<FeishuDraft>) => void
}) {
  const { t } = useTranslation()
  const headingId = React.useId()
  const provider = t(`settings.loginMethods.provider.${draft.domain}`)
  const modeLocked = isLocked(saved, 'registration')
  const tenantsLocked = isLocked(saved, 'allowed_tenant_keys')

  return (
    <SettingSection
      title={<span id={headingId}>{t('settings.loginSignup.newUsers.title')}</span>}
      description={t('settings.loginSignup.newUsers.description', { provider })}
      actions={modeLocked ? <DeploymentBadge /> : null}
      className={SETTINGS_CARD}
    >
      <RadioGroup
        aria-labelledby={headingId}
        value={draft.registration}
        disabled={modeLocked}
        onValueChange={(value) =>
          onChange({ registration: value as FeishuDraft['registration'] })
        }
        className="gap-0"
      >
        {MODES.map((mode) => (
          <label
            key={mode}
            className="flex cursor-pointer items-start gap-space-sm border-t border-line-subtle py-space-sm first:border-t-0 has-disabled:cursor-not-allowed"
          >
            <RadioGroupItem
              value={mode}
              aria-labelledby={`${headingId}-${mode}`}
              aria-describedby={`${headingId}-${mode}-hint`}
              className="mt-space-2xs"
            />
            <span className="flex min-w-0 flex-col">
              <span className="flex items-center gap-space-xs text-sm font-medium text-fg">
                <span id={`${headingId}-${mode}`}>
                  {t(`settings.loginSignup.newUsers.modes.${mode}.label`)}
                </span>
                {mode === 'approval' ? (
                  <Badge variant="outline">{t('settings.loginSignup.newUsers.default')}</Badge>
                ) : null}
              </span>
              <span id={`${headingId}-${mode}-hint`} className="text-xs text-fg-muted">
                {t(`settings.loginSignup.newUsers.modes.${mode}.description`)}
              </span>
            </span>
          </label>
        ))}
      </RadioGroup>
      <SettingRow
        label={t('settings.loginSignup.newUsers.tenants', { provider })}
        description={
          tenantsLocked
            ? t('settings.loginSignup.deploymentHint')
            : t('settings.loginSignup.newUsers.tenantsHint')
        }
        className="items-start"
      >
        {tenantsLocked ? <DeploymentBadge /> : null}
      </SettingRow>
      <div
        role="group"
        aria-label={t('settings.loginSignup.newUsers.tenants', { provider })}
        className="pb-space-sm"
      >
        <TagEditor
          value={draft.allowedTenantKeys}
          disabled={tenantsLocked}
          placeholder={t('settings.loginSignup.newUsers.tenantsPlaceholder')}
          onChange={(keys) => onChange({ allowedTenantKeys: normalizeTenantKeys(keys) })}
        />
        {draft.allowedTenantKeys.length === 0 ? (
          <p className="mt-space-2xs text-xs text-fg-subtle">
            {t('settings.loginSignup.newUsers.tenantsAny')}
          </p>
        ) : null}
      </div>
    </SettingSection>
  )
}
