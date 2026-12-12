import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input, type InputProps } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { ROUTES } from '@/constants'
import { nicknameSchema } from '@/pages/settings/profile/nickname'
import { PlatformKind, usePlatform } from '@/platform'
import { useAuthStore } from '@/stores/auth'
import { AuthAlert } from './components/auth-alert'
import {
  ConversationFrame,
  ConversationHeading,
} from './components/conversation-frame'
import { isEmailAddress } from './login-steps'

type Field = 'nickname' | 'email' | 'password' | 'confirmPassword'
type Issue = { field: Field; message: string }

function RegisterField({
  id,
  label,
  issue,
  ...props
}: InputProps & { id: Field; label: string; issue: Issue | null }) {
  const { t } = useTranslation()
  const error = issue?.field === id ? t(issue.message) : null
  return (
    <div className="space-y-space-xs">
      <Label htmlFor={id}>{label}</Label>
      <Input
        {...props}
        id={id}
        name={id}
        inputSize="lg"
        required
        variant={error ? 'destructive' : undefined}
        aria-invalid={!!error}
        aria-describedby={error ? id + '-error' : undefined}
      />
      {error && (
        <p id={id + '-error'} role="alert" className="text-sm text-danger-fg">
          {error}
        </p>
      )}
    </div>
  )
}

export function RegisterPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const platform = usePlatform()
  const { register, isLoading } = useAuthStore()
  const [accountStep, setAccountStep] = useState(false)
  const [fields, setFields] = useState<Record<Field, string>>({
    nickname: '',
    email: '',
    password: '',
    confirmPassword: '',
  })
  const [issue, setIssue] = useState<Issue | null>(null)
  const [failed, setFailed] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const pending = useRef(false)
  const previousStep = useRef(accountStep)

  useEffect(() => {
    const changed = previousStep.current !== accountStep
    previousStep.current = accountStep
    if (!changed && !issue) return
    const field = issue?.field ?? (accountStep ? 'password' : 'email')
    const input = form.current?.elements.namedItem(field)
    if (input instanceof HTMLInputElement) input.focus()
  }, [accountStep, issue])

  const bind = (id: Field) => ({
    id,
    issue,
    value: fields[id],
    disabled: isLoading,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const value = event.currentTarget.value
      setFields((prev) => ({ ...prev, [id]: value }))
      if (issue?.field === id || id === 'password') setIssue(null)
      setFailed(false)
    },
  })

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending.current || isLoading) return
    const nickname = nicknameSchema.safeParse(fields.nickname)
    const email = fields.email.trim()
    if (!nickname.success) {
      setIssue({ field: 'nickname', message: nickname.error.issues[0].message })
      return
    }
    if (!isEmailAddress(email)) {
      setIssue({ field: 'email', message: 'auth.login.validation.email' })
      return
    }
    if (!accountStep) {
      setIssue(null)
      setAccountStep(true)
      return
    }
    if (Array.from(fields.password).length < 4) {
      setIssue({ field: 'password', message: 'auth.login.validation.password' })
      return
    }
    if (fields.password !== fields.confirmPassword) {
      setIssue({
        field: 'confirmPassword',
        message: 'auth.register.passwordMismatch',
      })
      return
    }

    pending.current = true
    setFailed(false)
    setIssue(null)
    try {
      await register({
        nickname: nickname.data,
        email,
        password: fields.password,
      })
      navigate(ROUTES.HOME, { replace: true })
    } catch {
      setFailed(true)
    } finally {
      pending.current = false
    }
  }

  return (
    <ConversationFrame
      desktop={platform.kind === PlatformKind.DESKTOP}
      busy={isLoading}
      footer={
        <span>
          {t('auth.register.haveAccount')}{' '}
          <Link
            to={ROUTES.LOGIN}
            className="rounded-radius-sm font-medium text-accent-fg underline-offset-2 focus-ring hover:underline"
          >
            {t('auth.register.signIn')}
          </Link>
        </span>
      }
    >
      <ConversationHeading
        className="max-w-full [overflow-wrap:anywhere]"
        title={
          accountStep
            ? t('auth.register.passwordTitle')
            : t('auth.register.title')
        }
        description={
          accountStep ? fields.email.trim() : t('auth.register.description')
        }
      />
      <form
        ref={form}
        noValidate
        onSubmit={submit}
        aria-busy={isLoading || undefined}
        className="flex w-full max-w-sm flex-col gap-space-base"
      >
        <div className="flex items-center justify-center gap-space-sm text-xs text-fg-muted">
          <span aria-live="polite" aria-atomic="true">
            {t('auth.register.stepOf', {
              current: accountStep ? 2 : 1,
              total: 2,
            })}
          </span>
          <span aria-hidden="true" className="flex gap-space-2xs">
            <span className="h-1 w-6 rounded-radius-full bg-accent-solid" />
            <span
              className={
                accountStep
                  ? 'h-1 w-6 rounded-radius-full bg-accent-solid'
                  : 'h-1 w-6 rounded-radius-full bg-line'
              }
            />
          </span>
        </div>
        {failed && (
          <AuthAlert tone="error">{t('auth.register.failed')}</AuthAlert>
        )}
        {accountStep ? (
          <>
            <RegisterField
              {...bind('password')}
              label={t('auth.login.password')}
              type="password"
              autoComplete="new-password"
              minLength={4}
              helpText={t('auth.register.passwordHint')}
            />
            <RegisterField
              {...bind('confirmPassword')}
              label={t('auth.register.confirmPassword')}
              type="password"
              autoComplete="new-password"
              placeholder={t('auth.register.confirmPasswordPlaceholder')}
            />
          </>
        ) : (
          <>
            <RegisterField
              {...bind('nickname')}
              label={t('auth.register.nickname')}
              autoComplete="nickname"
              placeholder={t('auth.register.nicknamePlaceholder')}
            />
            <RegisterField
              {...bind('email')}
              label={t('auth.login.email')}
              autoComplete="email"
              type="email"
              placeholder={t('auth.login.emailPlaceholder')}
            />
          </>
        )}
        <div className="flex gap-space-sm">
          {accountStep && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={isLoading}
              onClick={() => {
                setIssue(null)
                setFailed(false)
                setAccountStep(false)
              }}
            >
              {t('auth.register.previous')}
            </Button>
          )}
          <Button
            type="submit"
            size="lg"
            className="min-w-0 flex-1"
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <Spinner size="sm" />
                {t('auth.register.submitting')}
              </>
            ) : accountStep ? (
              t('auth.register.submit')
            ) : (
              t('auth.register.next')
            )}
          </Button>
        </div>
      </form>
    </ConversationFrame>
  )
}
