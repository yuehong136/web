import React from 'react'
import { LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AdminFeishuLogin } from '@/api/admin'
import { SettingsTemplate } from '@/components/page-templates/settings-template'
import {
  AppScene,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { toast } from '@/lib/toast'
import { AdminGate } from '../admin/components/admin-gate'
import {
  useAdminFeishuLogin,
  useUpdateAdminFeishuLogin,
} from '../admin/hooks/use-admin-login-settings'
import { EnterpriseConnections } from './components/enterprise-connections'
import { FeishuLoginSection } from './components/feishu-login-section'
import { NewUserSection } from './components/new-user-section'
import { RegistrationQueue } from './components/registration-queue'
import {
  changesOf,
  draftFrom,
  problemOf,
  type FeishuDraft,
} from './feishu-draft'

const LoginSignupPanel = ({ onLogout }: { onLogout: () => void }) => {
  const { t } = useTranslation()
  const settings = useAdminFeishuLogin()
  const save = useUpdateAdminFeishuLogin()
  const saved = settings.data
  // The draft follows the saved settings: a new snapshot (after a save or a
  // refetch with changes) starts a fresh draft.
  const [editing, setEditing] = React.useState<{
    base: AdminFeishuLogin
    draft: FeishuDraft
    version: number
  } | null>(null)
  if (saved && editing?.base !== saved)
    setEditing({
      base: saved,
      draft: draftFrom(saved),
      version: (editing?.version ?? 0) + 1,
    })

  if (settings.isPending || (saved && !editing))
    return (
      <PageLoadingState
        scene={AppScene.CONSOLE}
        title={t('settings.loginSignup.loading')}
      />
    )
  if (settings.isError || !saved || !editing)
    return (
      <PageErrorState
        scene={AppScene.CONSOLE}
        title={t('settings.loginSignup.loadFailed')}
        description={t('settings.loginSignup.loadFailedDescription')}
        retryLabel={t('common.retry')}
        onRetry={() => void settings.refetch()}
      />
    )

  const { draft } = editing
  const changes = changesOf(saved, draft)
  const dirty = Object.keys(changes).length > 0
  const problem = dirty ? problemOf(saved, draft) : null
  const change = (patch: Partial<FeishuDraft>) =>
    setEditing({ ...editing, draft: { ...draft, ...patch } })

  const submit = () =>
    save.mutate(changes, {
      onSuccess: () => toast.success(t('settings.loginSignup.saved')),
      onError: () => toast.error(t('settings.loginSignup.saveFailed')),
    })

  return (
    <SettingsTemplate
      description={t('settings.loginSignup.description', {
        brand: t('layout.brandName'),
      })}
      actions={
        <>
          <Button variant="ghost" size="sm" onClick={onLogout}>
            <LogOut aria-hidden="true" />
            {t('settings.loginSignup.adminLogout')}
          </Button>
          <Button
            size="sm"
            disabled={!dirty || problem !== null}
            loading={save.isPending}
            onClick={submit}
          >
            {t('settings.loginSignup.save')}
          </Button>
        </>
      }
    >
      {problem ? (
        <Alert role="alert" variant="warning" className="mb-space-base text-sm">
          {t(`settings.loginSignup.problems.${problem}`)}
        </Alert>
      ) : null}
      <FeishuLoginSection
        key={editing.version}
        saved={saved}
        draft={draft}
        onChange={change}
      />
      <NewUserSection saved={saved} draft={draft} onChange={change} />
      <EnterpriseConnections />
      <RegistrationQueue />
    </SettingsTemplate>
  )
}

/**
 * Admin › Sign-in & sign-up: who may sign in and how. Talks to the separate
 * admin service, so it sits behind the administrator sign-in like the user
 * management page.
 */
export const LoginSignupPage: React.FC = () => (
  <AdminGate>{(logout) => <LoginSignupPanel onLogout={logout} />}</AdminGate>
)
