import React from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { webLoginAPI, type FeishuResult } from '@/api/web-login'
import { ROUTES } from '@/constants'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'
import { useLoginOptions } from '@/hooks/use-web-login-request'
import { PlatformKind, usePlatform } from '@/platform'
import { useAuthStore } from '@/stores/auth'
import {
  ConversationFrame,
  ConversationHeading,
} from './components/conversation-frame'
import {
  FeishuInClientDeclined,
  type InClientExit,
} from './components/feishu-in-client-declined'
import { FeishuLinkForm } from './components/feishu-link-form'
import { FeishuMoment } from './components/feishu-moment'
import { feishuView, type FeishuAction } from './feishu/feishu-view'
import {
  finishFlowOnce,
  finishInClientOnce,
  readCallbackParams,
  type FinishedFlow,
  type InClientFinish,
} from './feishu/finish-flow'
import {
  allowAutoSignIn,
  findInClientFlow,
  rememberFeishuAccount,
  suppressAutoSignIn,
  type FeishuIntent,
} from './feishu/flow-storage'
import { startFeishuFlow } from './feishu/start-feishu'

type Declined = Extract<InClientFinish, { kind: 'declined' }>

type Phase =
  | { kind: 'working' }
  | { kind: 'moment'; flow: FinishedFlow }
  | { kind: 'link'; flow: FinishedFlow; error: string | null }
  /** The Feishu client did not sign the user in: ask how to go on. */
  | { kind: 'declined'; declined: Declined }

/** Where a flow came from, for a fresh one or for leaving. */
type FlowOrigin = { intent: FeishuIntent; returnTo: string }

const isWebUrl = (value: string | null | undefined): value is string =>
  Boolean(value && /^https?:\/\//i.test(value))

/** Remembers who signed in for the sign-in page's "continue as". */
const rememberAccount = (result: FeishuResult) => {
  const name = result.user?.nickname || result.profile?.name
  if (!name) return
  const avatar = result.profile?.avatar_url ?? result.user?.avatar
  rememberFeishuAccount({ name, avatarUrl: isWebUrl(avatar) ? avatar : null })
}

/**
 * Where Feishu sends the browser back to: finishes the flow and either lands
 * the user (signed in, or back on the settings page after a link) or stays in
 * the conversation with the next step. Its path is the redirect URI.
 *
 * Inside the Feishu client the sign-in page comes here with no query: the
 * page asks the client for the code (the client allows that only on a
 * redirect URI) and finishes the same way.
 */
export const FeishuCallbackPage: React.FC = () => {
  const { t } = useTranslation()
  const platform = usePlatform()
  const navigate = useNavigate()
  const location = useLocation()
  const startSession = useAuthStore((state) => state.startSession)
  const options = useLoginOptions()
  const domain = options.data?.feishu.domain ?? 'feishu'
  const passwordEnabled = options.data?.password.enabled ?? true
  const provider = t(`auth.feishu.provider.${domain}`)
  const brand = t('layout.brandName')
  const [params] = React.useState(() => readCallbackParams(location.search))
  // Feishu sent a query back: a redirect flow, whatever this tab started.
  const [inClient] = React.useState(() =>
    params.state || params.code || params.error ? null : findInClientFlow(),
  )
  const [phase, setPhase] = React.useState<Phase>({ kind: 'working' })
  const [pending, setPending] = React.useState<FeishuAction | null>(null)
  const { copiedStates, copyWithFeedback } = useCopyFeedback()
  const landed = React.useRef<unknown>(null)

  const land = React.useCallback(
    (flow: FinishedFlow) => {
      const { result, session } = flow
      if (session && result.user) {
        startSession(session, result.user)
        rememberAccount(result)
        allowAutoSignIn()
      }
      if (flow.intent === 'link' && result.outcome === 'linked') {
        navigate(ROUTES.SETTINGS_LOGIN_METHODS, {
          replace: true,
          state: { feishuLinked: true },
        })
        return
      }
      if (
        result.outcome === 'signed_in' &&
        !result.account_created &&
        session
      ) {
        navigate(flow.returnTo, { replace: true })
        return
      }
      setPhase({ kind: 'moment', flow })
    },
    [navigate, startSession],
  )

  // Keep the authorization code out of history and of anything reading the URL.
  React.useEffect(() => {
    if (location.search) navigate(location.pathname, { replace: true })
  }, [location.pathname, location.search, navigate])

  /** Feishu's authorize page instead; the page stays busy while the tab leaves. */
  const authorizeInstead = React.useCallback(
    async ({ intent, returnTo }: FlowOrigin) => {
      const failed = (outcome: FinishedFlow['result']['outcome']) =>
        land({ intent, returnTo, result: { outcome }, session: null })
      try {
        const started = await startFeishuFlow(intent, returnTo)
        if (!started.started) failed(started.outcome)
        else await new Promise<never>(() => {})
      } catch {
        failed('unavailable')
      }
    },
    [land],
  )

  React.useEffect(() => {
    let active = true
    const once =
      <T,>(handle: (value: T) => void) =>
      (value: T) => {
        if (!active || landed.current === value) return
        landed.current = value
        handle(value)
      }
    if (inClient)
      void finishInClientOnce(inClient).then(
        once((outcome: InClientFinish) => {
          if (outcome.kind === 'finished') land(outcome.flow)
          else if (outcome.kind === 'declined')
            setPhase({ kind: 'declined', declined: outcome })
          // The client cannot do it: Feishu's authorize page can.
          else void authorizeInstead(outcome)
        }),
      )
    else void finishFlowOnce(params).then(once(land))
    return () => {
      active = false
    }
  }, [params, inClient, land, authorizeInstead])

  /** Back to the sign-in page, which must not sign in on its own again. */
  const toSignIn = ({ returnTo }: FlowOrigin) => {
    suppressAutoSignIn()
    navigate(ROUTES.LOGIN, { replace: true, state: { from: returnTo } })
  }

  const run = async (action: FeishuAction, task: () => Promise<void>) => {
    setPending(action)
    try {
      await task()
    } finally {
      setPending(null)
    }
  }

  const act = (flow: FinishedFlow) => (action: FeishuAction) => {
    const ticket = flow.result.ticket
    switch (action) {
      case 'create-account':
      case 'request-access':
        if (!ticket) return
        void run(action, async () => {
          try {
            const answer = await webLoginAPI.registerFeishu(ticket)
            land({ ...flow, ...answer })
          } catch {
            land({ ...flow, result: { outcome: 'unavailable' }, session: null })
          }
        })
        return
      case 'link-account':
        setPhase({ kind: 'link', flow, error: null })
        return
      case 'retry-feishu':
        // Started: the tab is on its way to Feishu; the button stays busy.
        void run(action, () => authorizeInstead(flow))
        return
      case 'copy-request': {
        const { profile } = flow.result
        const text =
          flow.result.outcome === 'not_in_app_scope'
            ? t('auth.feishu.copy.scope', { brand, provider })
            : t('auth.feishu.copy.request', {
                brand,
                provider,
                name: profile?.name || t('auth.feishu.fallbackName'),
                org: profile?.tenant_key || '-',
              })
        void copyWithFeedback(text, 'request')
        return
      }
      case 'use-email':
      case 'back-to-sign-in':
        toSignIn(flow)
        return
      case 'continue':
        navigate(flow.returnTo, { replace: true })
        return
      case 'ask-question':
        navigate(ROUTES.HOME, { replace: true })
        return
      case 'upload-document':
        navigate(ROUTES.KNOWLEDGE, { replace: true })
        return
      case 'back-to-settings':
        navigate(ROUTES.SETTINGS_LOGIN_METHODS, { replace: true })
        return
    }
  }

  const link =
    (flow: FinishedFlow) =>
    (credentials: { email: string; password: string }) => {
      const ticket = flow.result.ticket
      if (!ticket) return
      void run('link-account', async () => {
        try {
          const answer = await webLoginAPI.linkFeishu({
            ticket,
            ...credentials,
          })
          if (answer.result.outcome !== 'invalid_credentials') {
            land({ ...flow, ...answer })
            return
          }
          const left = answer.result.attempts_left
          setPhase({
            kind: 'link',
            flow: {
              ...flow,
              result: {
                ...flow.result,
                ticket: answer.result.ticket ?? ticket,
              },
            },
            error:
              left === undefined
                ? t('auth.feishu.link.wrong')
                : `${t('auth.feishu.link.wrong')} ${t('auth.feishu.link.attemptsLeft', { count: left })}`,
          })
        } catch {
          setPhase({
            kind: 'link',
            flow,
            error: t('common.errors.loginFailed'),
          })
        }
      })
    }

  const declinedExit = (intent: FeishuIntent): InClientExit =>
    intent === 'link'
      ? 'back-to-settings'
      : passwordEnabled
        ? 'use-email'
        : 'back-to-sign-in'

  const content = () => {
    if (phase.kind === 'working')
      return (
        <div role="status" className="w-full">
          {inClient ? (
            <ConversationHeading
              title={t('auth.feishu.inClient.signingIn', { provider })}
              description={t('auth.feishu.inClient.signingInHint', {
                provider,
              })}
            />
          ) : (
            <ConversationHeading
              title={t('auth.feishu.checking')}
              description={t('auth.feishu.checkingHint', { provider })}
            />
          )}
        </div>
      )
    if (phase.kind === 'declined') {
      const { declined } = phase
      const exit = declinedExit(declined.intent)
      return (
        <FeishuInClientDeclined
          domain={domain}
          failure={declined.failure}
          exit={exit}
          authorizing={pending === 'retry-feishu'}
          onAuthorize={() =>
            void run('retry-feishu', () => authorizeInstead(declined))
          }
          onExit={() =>
            exit === 'back-to-settings'
              ? navigate(ROUTES.SETTINGS_LOGIN_METHODS, { replace: true })
              : toSignIn(declined)
          }
        />
      )
    }
    if (phase.kind === 'link')
      return (
        <FeishuLinkForm
          busy={pending === 'link-account'}
          error={phase.error}
          onSubmit={link(phase.flow)}
          onCancel={() => setPhase({ kind: 'moment', flow: phase.flow })}
        />
      )
    const view = feishuView(phase.flow.result, phase.flow.intent, {
      passwordEnabled,
    })
    return (
      <FeishuMoment
        view={view}
        result={phase.flow.result}
        domain={domain}
        pending={pending}
        copied={Boolean(copiedStates.request)}
        onAction={act(phase.flow)}
      />
    )
  }

  return (
    <ConversationFrame
      desktop={platform.kind === PlatformKind.DESKTOP}
      busy={phase.kind === 'working' || pending !== null}
    >
      {content()}
    </ConversationFrame>
  )
}
