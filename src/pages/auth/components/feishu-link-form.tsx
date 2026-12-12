import React from 'react'
import { LockKeyhole, Mail } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { isEmailAddress } from '../login-steps'
import { ConversationActions, ConversationHeading } from './conversation-frame'

interface FeishuLinkFormProps {
  busy: boolean
  /** Why the last try failed. */
  error: string | null
  onSubmit: (credentials: { email: string; password: string }) => void
  onCancel: () => void
}

/**
 * ② Link the Feishu account to an existing account: the user proves they own
 * it with its email and password once. Nothing is linked by email alone.
 */
export function FeishuLinkForm({
  busy,
  error,
  onSubmit,
  onCancel,
}: FeishuLinkFormProps) {
  const { t } = useTranslation()
  const brand = t('layout.brandName')
  const [email, setEmail] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [invalid, setInvalid] = React.useState<{
    email?: string
    password?: string
  }>({})

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const next = {
      email: isEmailAddress(email)
        ? undefined
        : t('auth.login.validation.email'),
      password: password ? undefined : t('auth.conversation.passwordRequired'),
    }
    setInvalid(next)
    if (next.email || next.password) return
    onSubmit({ email: email.trim(), password })
  }

  return (
    <div className="flex w-full flex-col items-center gap-space-lg" data-feishu-moment="link">
      <ConversationHeading
        title={t('auth.feishu.link.title')}
        description={t('auth.feishu.link.description')}
      />
      <form
        noValidate
        onSubmit={submit}
        aria-busy={busy || undefined}
        className="flex w-full max-w-sm flex-col gap-space-base"
      >
        <Input
          label={t('auth.feishu.link.email')}
          type="email"
          autoComplete="username"
          // The form is the step's only task; focusing it saves a click.
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={invalid.email}
          leftIcon={<Mail className="size-icon-sm" />}
        />
        <Input
          label={t('auth.feishu.link.password')}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={invalid.password}
          leftIcon={<LockKeyhole className="size-icon-sm" />}
        />
        {error ? (
          <p role="alert" className="text-sm text-danger-fg">
            {error}
          </p>
        ) : null}
        <ConversationActions className="mt-space-xs">
          <Button type="submit" loading={busy}>
            {t('auth.feishu.link.submit')}
          </Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
            {t('auth.feishu.link.cancel')}
          </Button>
        </ConversationActions>
        <p className="text-center text-xs text-fg-subtle">
          {t('auth.feishu.link.note', { brand })}
        </p>
      </form>
    </div>
  )
}
