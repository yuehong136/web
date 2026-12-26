import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  CircleOff,
  KeyRound,
  SearchX,
  ServerCrash,
  ShieldX,
} from 'lucide-react'
import { BrandMark } from '@/components/layout/brand-mark'
import { Button } from '@/components/ui/button'
import { PageErrorState } from '@/components/patterns'
import { ROUTES } from '@/constants'

export enum RouteErrorKind {
  NOT_FOUND = 'not-found',
  UNAUTHORIZED = 'unauthorized',
  FORBIDDEN = 'forbidden',
  SERVER = 'server',
  UNEXPECTED = 'unexpected',
}

interface RouteRecoveryPageProps {
  kind: RouteErrorKind
  onRetry?: () => void
  /**
   * `screen` stands alone (root errors, signed-out pages); `surface` fills the
   * workbench's main area, so the rail and panels stay usable around it.
   */
  placement?: 'screen' | 'surface'
  /** `h2` where the layout around the page keeps its own h1. */
  titleAs?: 'h1' | 'h2'
}

const copyKeys = {
  [RouteErrorKind.NOT_FOUND]: 'notFound',
  [RouteErrorKind.UNAUTHORIZED]: 'unauthorized',
  [RouteErrorKind.FORBIDDEN]: 'forbidden',
  [RouteErrorKind.SERVER]: 'server',
  [RouteErrorKind.UNEXPECTED]: 'unexpected',
} as const

const recoveryIcons = {
  [RouteErrorKind.NOT_FOUND]: SearchX,
  [RouteErrorKind.UNAUTHORIZED]: KeyRound,
  [RouteErrorKind.FORBIDDEN]: ShieldX,
  [RouteErrorKind.SERVER]: ServerCrash,
  [RouteErrorKind.UNEXPECTED]: CircleOff,
} as const

export function RouteRecoveryPage({
  kind,
  onRetry,
  placement = 'screen',
  titleAs = 'h1',
}: RouteRecoveryPageProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const inSurface = placement === 'surface'
  const Landmark = inSurface ? 'section' : 'main'
  const copyKey = copyKeys[kind]
  const RecoveryIcon = recoveryIcons[kind]

  useEffect(() => {
    mainRef.current?.focus()
  }, [kind])

  // Leaving is the way out where nothing else can help, and second to
  // signing in or trying again where one of those can.
  const homeAction = (variant?: 'outline') => (
    <Button
      type="button"
      variant={variant}
      data-route-recovery-action="home"
      onClick={() => navigate(ROUTES.HOME, { replace: true })}
    >
      {t('routeErrors.actions.home')}
    </Button>
  )

  let action: React.ReactNode
  if (kind === RouteErrorKind.UNAUTHORIZED) {
    const from = `${location.pathname}${location.search}${location.hash}`
    action = (
      <>
        <Button
          type="button"
          data-route-recovery-action="login"
          onClick={() =>
            navigate(ROUTES.LOGIN, { replace: true, state: { from } })
          }
        >
          {t('routeErrors.actions.login')}
        </Button>
        {homeAction('outline')}
      </>
    )
  } else if (
    kind === RouteErrorKind.SERVER ||
    kind === RouteErrorKind.UNEXPECTED
  ) {
    action = (
      <>
        <Button
          type="button"
          data-route-recovery-action="retry"
          onClick={onRetry ?? (() => window.location.reload())}
        >
          {t('routeErrors.actions.retry')}
        </Button>
        {homeAction('outline')}
      </>
    )
  } else {
    action = (
      <>
        <Button
          type="button"
          variant="outline"
          data-route-recovery-action="back"
          onClick={() => navigate(-1)}
        >
          {t('routeErrors.actions.back')}
        </Button>
        {homeAction()}
      </>
    )
  }

  return (
    <Landmark
      ref={mainRef}
      tabIndex={-1}
      data-route-error-kind={kind}
      data-route-error-placement={placement}
      aria-label={t(`routeErrors.${copyKey}.title`)}
      role={kind === RouteErrorKind.NOT_FOUND ? undefined : 'alert'}
      className={
        inSurface
          ? 'flex h-full min-h-0 flex-col overflow-y-auto bg-surface outline-hidden'
          : 'flex min-h-dvh flex-col bg-canvas outline-hidden'
      }
    >
      {/* Standalone recovery pages keep the wordmark; in the shell the rail has it. */}
      {inSurface ? null : (
        <BrandMark className="self-start px-space-lg pt-space-lg" />
      )}
      <PageErrorState
        className="flex-1"
        titleAs={titleAs}
        title={t(`routeErrors.${copyKey}.title`)}
        description={t(`routeErrors.${copyKey}.description`)}
        icon={<RecoveryIcon className="size-icon-lg" aria-hidden="true" />}
        action={action}
      />
    </Landmark>
  )
}
