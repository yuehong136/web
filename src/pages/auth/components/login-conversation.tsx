import React from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { APIError } from '@/api/client-types'
import type { FeishuOutcome, LoginOptions } from '@/api/web-login'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Button } from '@/components/ui/button'
import { KbdShortcut } from '@/components/ui/kbd'
import { ROUTES } from '@/constants'
import { useConsumedSearchFlag } from '@/hooks/use-consumed-search-flag'
import { useLoginOptions } from '@/hooks/use-web-login-request'
import { useAuthStore } from '@/stores/auth'
import { feishuView } from '../feishu/feishu-view'
import {
  allowAutoSignIn,
  autoSignInSuppressed,
  readRememberedFeishuAccount,
} from '../feishu/flow-storage'
import { canSignInInClient, isFeishuClient } from '../feishu/in-client'
import { startFeishuFlow } from '../feishu/start-feishu'
import { getSafeLoginRedirect } from '../login-redirect'
import { initialLoginStep, nextLoginStep } from '../login-steps'
import {
  ConversationActions,
  ConversationFrame,
  ConversationHeading,
} from './conversation-frame'
import { FeishuButton } from './feishu-button'
import { LoginComposer } from './login-composer'

/** The backend's answer to a wrong email or password. */
const AUTHENTICATION_ERROR = '109'

const partOfDay = (hour: number) =>
  hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening'

type FeishuState =
  | { kind: 'idle' }
  /** In-client: on the way to the callback page, which asks the client. */
  | { kind: 'opening'; inClient: boolean }
  | { kind: 'blocked'; outcome: FeishuOutcome }
  | { kind: 'failed' }

const registrationEnabled = (options: LoginOptions | undefined) =>
  import.meta.env.VITE_ENABLE_REGISTRATION === 'true' &&
  (options?.password.registration ?? false)

/**
 * The sign-in page: a greeting, then one field. Email first; where Feishu
 * sign-in is on, a choice between Feishu and the password; then the password.
 * Feishu itself happens on Feishu's page, the callback page takes it from there.
 *
 * Opened inside the Feishu client, the page signs in with Feishu on its own
 * (the client vouches for the user) unless the user signed out or chose
 * another way in this tab.
 */
export function LoginConversation({ desktop }: { desktop: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const login = useAuthStore((state) => state.login)
  const options = useLoginOptions()
  const [expired] = useConsumedSearchFlag('expired', 'true')
  const [step, dispatch] = React.useReducer(nextLoginStep, initialLoginStep)
  const [signingIn, setSigningIn] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [feishuState, setFeishuState] = React.useState<FeishuState>({
    kind: 'idle',
  })
  const [hour] = React.useState(() => new Date().getHours())
  const [remembered] = React.useState(readRememberedFeishuAccount)
  const [autoSignIn] = React.useState(
    () => isFeishuClient(navigator.userAgent) && !autoSignInSuppressed(),
  )
  const autoStarted = React.useRef(false)
  const brand = t('layout.brandName')

  const returnTo = getSafeLoginRedirect(
    (location.state as { from?: unknown } | null)?.from,
  )
  // Until the options load, offer the password: it is on unless turned off.
  const passwordEnabled = options.data?.password.enabled ?? true
  const feishu = options.data?.feishu.enabled ? options.data.feishu : null
  const nothingEnabled = options.isSuccess && !passwordEnabled && !feishu
  const provider = t(`auth.feishu.provider.${feishu?.domain ?? 'feishu'}`)
  const inClient = canSignInInClient(options.data)
  // Inside Feishu, until the options say whether Feishu sign-in is on.
  const awaitingAutoSignIn =
    autoSignIn && !options.isSuccess && !options.isError

  const continueWithFeishu = React.useCallback(async () => {
    setFeishuState({ kind: 'opening', inClient })
    try {
      const started = await startFeishuFlow('login', returnTo, {
        inClient,
        open: (path) => navigate(path, { replace: true }),
      })
      if (!started.started)
        setFeishuState({ kind: 'blocked', outcome: started.outcome })
    } catch {
      setFeishuState({ kind: 'failed' })
    }
  }, [inClient, navigate, returnTo])

  React.useEffect(() => {
    if (!autoSignIn || !inClient || autoStarted.current) return
    autoStarted.current = true
    void continueWithFeishu()
  }, [autoSignIn, inClient, continueWithFeishu])

  const signIn = async (password: string) => {
    setSigningIn(true)
    setError(null)
    try {
      await login(step.email, password)
      allowAutoSignIn()
      navigate(returnTo, { replace: true })
    } catch (failure) {
      setSigningIn(false)
      setError(
        failure instanceof APIError && failure.code === AUTHENTICATION_ERROR
          ? feishu
            ? t('auth.conversation.wrongPasswordFeishu', { provider })
            : t('auth.conversation.wrongPassword')
          : t('common.errors.loginFailed'),
      )
    }
  }

  const opening = feishuState.kind === 'opening'
  const signingInHere =
    awaitingAutoSignIn || (feishuState.kind === 'opening' && feishuState.inClient)
  const feishuNotice =
    feishuState.kind === 'blocked'
      ? t(
          `auth.feishu.moments.${
            feishuView({ outcome: feishuState.outcome }, 'login', {
              passwordEnabled,
            }).moment
          }.title`,
          { provider, brand, name: t('auth.feishu.fallbackName') },
        )
      : feishuState.kind === 'failed'
        ? t('auth.conversation.feishuFailed')
        : null

  const feishuEntry = feishu ? (
    remembered ? (
      <Button
        variant="outline"
        size="lg"
        className="rounded-radius-full"
        title={t('auth.conversation.rememberedHint', { provider })}
        disabled={opening}
        onClick={() => void continueWithFeishu()}
      >
        <span aria-hidden="true" className="inline-flex">
          <EntityAvatar
            size="xs"
            shape="circle"
            name={remembered.name}
            src={remembered.avatarUrl}
            tone="neutral"
          />
        </span>
        {t('auth.conversation.continueAs', { name: remembered.name })}
        {/* Like Google's personalised button: the person first, the provider's mark last. */}
        <span aria-hidden="true" className="inline-flex">
          <ProviderLogo provider={feishu.domain} size="md" tile={false} />
        </span>
      </Button>
    ) : (
      <FeishuButton
        domain={feishu.domain}
        variant="outline"
        className="rounded-radius-full"
        busy={opening}
        onClick={() => void continueWithFeishu()}
      >
        {t('auth.conversation.continueWith', { provider })}
      </FeishuButton>
    )
  ) : null

  const heading = expired ? (
    <ConversationHeading
      title={t('auth.conversation.expiredTitle')}
      description={t('auth.conversation.expiredDescription')}
    />
  ) : (
    <ConversationHeading
      title={t(`auth.conversation.greeting.${partOfDay(hour)}`)}
      description={t('auth.conversation.description', { brand })}
    />
  )

  const body = () => {
    if (nothingEnabled)
      return (
        <p className="text-center text-sm text-fg-muted">
          {t('auth.conversation.noMethods')}
        </p>
      )
    if (opening || signingInHere)
      return (
        <div
          role="status"
          className="flex flex-col items-center gap-space-2xs text-center"
        >
          <p className="text-sm font-medium text-fg">
            {signingInHere
              ? t('auth.feishu.inClient.signingIn', { provider })
              : t('auth.conversation.openingFeishu', { provider })}
          </p>
          <p className="text-xs text-fg-subtle">
            {signingInHere
              ? t('auth.feishu.inClient.signingInHint', { provider })
              : t('auth.conversation.openingFeishuHint', { provider })}
          </p>
        </div>
      )
    if (!passwordEnabled && feishu)
      return (
        <ConversationActions>
          <FeishuButton
            domain={feishu.domain}
            onClick={() => void continueWithFeishu()}
          >
            {remembered
              ? t('auth.conversation.continueAs', { name: remembered.name })
              : t('auth.conversation.continueWith', { provider })}
          </FeishuButton>
        </ConversationActions>
      )
    if (step.kind === 'choose' && feishu)
      return (
        <div className="flex w-full flex-col items-center gap-space-base">
          <p className="self-end rounded-radius-lg bg-fill-muted px-space-base py-space-xs text-sm text-fg">
            {step.email}
          </p>
          <p className="text-center text-sm text-fg-muted">
            {t('auth.conversation.feishuOn', { provider })}
          </p>
          <ConversationActions>
            <FeishuButton
              domain={feishu.domain}
              onClick={() => void continueWithFeishu()}
            >
              {t('auth.conversation.continueWith', { provider })}
            </FeishuButton>
            <Button
              variant="outline"
              size="lg"
              onClick={() => dispatch({ type: 'use-password' })}
            >
              {t('auth.conversation.enterPassword')}
            </Button>
            <Button
              variant="ghost"
              size="lg"
              onClick={() => dispatch({ type: 'change-email' })}
            >
              {t('auth.conversation.changeEmail')}
            </Button>
          </ConversationActions>
        </div>
      )
    return (
      <div className="flex w-full flex-col items-center gap-space-base">
        <LoginComposer
          key={step.kind}
          mode={step.kind === 'password' ? 'password' : 'email'}
          email={step.email}
          busy={signingIn}
          error={error}
          emailPlaceholder={
            feishu
              ? t('auth.conversation.emailPlaceholderFeishu', { provider })
              : t('auth.conversation.emailPlaceholder')
          }
          onEmail={(email) =>
            dispatch({
              type: 'submit-email',
              email,
              feishuEnabled: Boolean(feishu),
            })
          }
          onPassword={(password) => void signIn(password)}
          onChangeEmail={() => {
            setError(null)
            dispatch({ type: 'change-email' })
          }}
        />
        {step.kind === 'email' ? feishuEntry : null}
      </div>
    )
  }

  const footer = (
    <>
      {passwordEnabled ? (
        <span className="hidden items-center gap-space-2xs sm:inline-flex">
          <KbdShortcut keys="Enter" />
          {t('auth.conversation.enterToContinue')}
        </span>
      ) : null}
      <span>{t('auth.conversation.selfHosted')}</span>
      {registrationEnabled(options.data) ? (
        <span>
          {t('auth.login.noAccount')}{' '}
          <Link
            to={ROUTES.REGISTER}
            className="rounded-radius-sm font-medium text-accent-fg underline-offset-2 hover:underline focus-ring"
          >
            {t('auth.login.register')}
          </Link>
        </span>
      ) : (
        <span>
          {feishu && feishu.registration !== 'closed'
            ? t('auth.conversation.noAccountFeishu', { provider })
            : t('auth.conversation.noAccountAskAdmin')}
        </span>
      )}
    </>
  )

  return (
    <ConversationFrame
      desktop={desktop}
      busy={opening || signingInHere || signingIn}
      footer={footer}
    >
      {heading}
      {body()}
      {feishuNotice ? (
        <p role="alert" className="text-center text-sm text-danger-fg">
          {feishuNotice}
        </p>
      ) : null}
    </ConversationFrame>
  )
}
