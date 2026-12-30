import React from 'react'
import { ArrowUp, Eye, EyeOff, Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import '@/components/patterns/chat/prompt-input.css'
import { isEmailAddress } from '../login-steps'

interface LoginComposerProps {
  mode: 'email' | 'password'
  /** The email being signed in; filled into the field in email mode. */
  email: string
  busy: boolean
  /** A failed sign-in, shown under the field. */
  error?: string | null
  /** Email-mode placeholder; mentions Feishu where it is on. */
  emailPlaceholder: string
  onEmail: (email: string) => void
  onPassword: (password: string) => void
  onChangeEmail: () => void
}

/**
 * The one field of the sign-in conversation, styled as the home composer: the
 * email first, then the password under a chip that names the email. Remount
 * it (key by mode) to start a step with a fresh field.
 */
export function LoginComposer({
  mode,
  email,
  busy,
  error,
  emailPlaceholder,
  onEmail,
  onPassword,
  onChangeEmail,
}: LoginComposerProps) {
  const { t } = useTranslation()
  const fieldId = React.useId()
  const errorId = React.useId()
  const [value, setValue] = React.useState(mode === 'email' ? email : '')
  const [visible, setVisible] = React.useState(false)
  const [invalid, setInvalid] = React.useState<string | null>(null)
  const message = invalid ?? error ?? null

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (mode === 'email') {
      if (!isEmailAddress(value)) {
        setInvalid(t('auth.login.validation.email'))
        return
      }
      onEmail(value.trim())
      return
    }
    if (!value) {
      setInvalid(t('auth.conversation.passwordRequired'))
      return
    }
    onPassword(value)
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-busy={busy || undefined}
      className="tide-composer flex w-full flex-col gap-space-sm"
    >
      {mode === 'password' ? (
        <button
          type="button"
          onClick={onChangeEmail}
          className="inline-flex max-w-full items-center gap-space-xs self-start rounded-radius-full border border-line-subtle bg-surface px-space-sm py-space-2xs text-xs text-fg-muted focus-ring transition-colors duration-(--motion-fast) hover:text-fg"
        >
          <span className="min-w-0 truncate">{email}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-space-2xs text-accent-fg">
            <Pencil aria-hidden="true" className="size-3" />
            {t('auth.conversation.changeEmail')}
          </span>
        </button>
      ) : null}
      <div className="prompt-input">
        <div className="flex items-center gap-space-sm py-space-sm ps-space-lg pe-space-sm">
          <label htmlFor={fieldId} className="sr-only">
            {mode === 'email'
              ? t('auth.conversation.emailLabel')
              : t('auth.login.password')}
          </label>
          {/* eslint-disable-next-line no-restricted-syntax -- The composer box (.prompt-input) draws the field's chrome and focus glow; the shared Input brings its own border and ring. */}
          <input
            id={fieldId}
            // Remounted per step, so focusing the step's one field is expected.
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            type={mode === 'email' ? 'email' : visible ? 'text' : 'password'}
            autoComplete={mode === 'email' ? 'username' : 'current-password'}
            inputMode={mode === 'email' ? 'email' : undefined}
            spellCheck={false}
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              setInvalid(null)
            }}
            placeholder={
              mode === 'email'
                ? emailPlaceholder
                : t('auth.login.passwordPlaceholder')
            }
            aria-invalid={message ? true : undefined}
            aria-describedby={message ? errorId : undefined}
            className="min-h-[var(--control-height-lg)] min-w-0 flex-1 border-0 bg-transparent text-base text-fg outline-hidden placeholder:text-fg-subtle focus:ring-0"
          />
          {mode === 'password' ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-pressed={visible}
              aria-label={
                visible
                  ? t('auth.login.hidePassword')
                  : t('auth.login.showPassword')
              }
              onClick={() => setVisible((shown) => !shown)}
            >
              {visible ? (
                <EyeOff aria-hidden="true" />
              ) : (
                <Eye aria-hidden="true" />
              )}
            </Button>
          ) : null}
          <Button
            type="submit"
            size="icon"
            data-composer-send
            aria-label={t('auth.conversation.continue')}
            disabled={busy}
          >
            {busy ? <Spinner size="sm" /> : <ArrowUp aria-hidden="true" />}
          </Button>
        </div>
      </div>
      {message ? (
        <p
          id={errorId}
          role="alert"
          className="ps-space-lg text-sm text-danger-fg"
        >
          {message}
        </p>
      ) : null}
    </form>
  )
}
