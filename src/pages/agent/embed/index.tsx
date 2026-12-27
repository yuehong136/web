import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ScopedTheme } from '@/themes'
import { DocumentImageAccess } from '@/hooks/use-document-image'
import { useRouteLocale } from '@/locales/use-route-locale'
import { useEmbedAccess } from './use-embed-access'
import { useEmbedBridge } from './use-embed-bridge'
import {
  EmbedShell,
  EmbedWaitingHost,
  EmbedAccessError,
  EmbedAuthError,
} from './embed-shell'
import {
  installApiClientPatch,
  setEmbedJwt,
  clearEmbedJwt,
} from './apiclient-embed-patch'
import { EmbedAuthorised } from './embed-authorised'
import type { EmbedAccess } from './use-embed-access'
import type { EmbedInbound, EmbedThemeValue } from './protocol'

type AuthState = 'pending' | 'authorised' | 'expired'

export default function AgentEmbedPage() {
  const { id } = useParams()
  const { access, error } = useEmbedAccess()

  if (error || !access) {
    return <EmbedAccessError message={error ?? 'Embed access misconfigured.'} />
  }

  return <EmbedRoot key={id} access={access} />
}

function EmbedRoot({ access }: { access: EmbedAccess }) {
  const [hostLocale, setHostLocale] = useState<{
    source: unknown
    value: unknown
  }>()
  useRouteLocale(
    hostLocale && hostLocale.source === access.locale
      ? hostLocale.value
      : access.locale,
  )
  const [authState, setAuthState] = useState<AuthState>('pending')
  // A host override belongs to the current theme parameter. Drop it on
  // navigation without remounting the authorised canvas or persisting it.
  const [hostTheme, setHostTheme] = useState<{
    source: EmbedThemeValue | undefined
    value: EmbedThemeValue
  }>()
  if (hostTheme && hostTheme.source !== access.theme) setHostTheme(undefined)
  const theme = hostTheme?.value ?? access.theme
  const [resizeTarget, setResizeTarget] = useState<HTMLDivElement | null>(null)
  const handleContainerRef = useCallback((node: HTMLDivElement | null) => {
    setResizeTarget(node)
  }, [])

  // Install the apiClient patch exactly once. The onAuthExpired callback is
  // stable via ref so we can mutate the auth state without re-installing.
  const onAuthExpiredRef = useRef<() => void>(() => undefined)
  useEffect(() => {
    installApiClientPatch({
      onAuthExpired: () => onAuthExpiredRef.current(),
    })
  }, [])

  // Inbound handlers
  const handleInit = useCallback(
    (msg: Extract<EmbedInbound, { type: 'embed-init' }>) => {
      setEmbedJwt(msg.jwt)
      if (msg.theme) setHostTheme({ source: access.theme, value: msg.theme })
      if (msg.locale)
        setHostLocale({ source: access.locale, value: msg.locale })
      setAuthState('authorised')
    },
    [access.locale, access.theme],
  )

  const handleAuthRefreshed = useCallback(
    (msg: Extract<EmbedInbound, { type: 'auth-refreshed' }>) => {
      setEmbedJwt(msg.jwt)
      setAuthState('authorised')
    },
    [],
  )

  const handleSetTheme = useCallback(
    (msg: Extract<EmbedInbound, { type: 'set-theme' }>) => {
      setHostTheme({ source: access.theme, value: msg.theme })
    },
    [access.theme],
  )

  const handleSetLocale = useCallback(
    (msg: Extract<EmbedInbound, { type: 'set-locale' }>) => {
      setHostLocale({ source: access.locale, value: msg.locale })
    },
    [access.locale],
  )

  // Trigger-save is wired below once we have the save callback in scope.
  const triggerSaveRef = useRef<() => void>(() => undefined)
  const handleTriggerSave = useCallback(() => {
    triggerSaveRef.current()
  }, [])

  const bridge = useEmbedBridge({
    parentOrigin: access.parentOrigin,
    resizeTarget,
    onInit: handleInit,
    onAuthRefreshed: handleAuthRefreshed,
    onSetTheme: handleSetTheme,
    onSetLocale: handleSetLocale,
    onTriggerSave: handleTriggerSave,
  })

  // Wire onAuthExpired now that we have the bridge.
  useEffect(() => {
    onAuthExpiredRef.current = () => {
      clearEmbedJwt()
      setAuthState('expired')
      bridge.postToParent({ type: 'auth-expired' })
    }
  }, [bridge])

  if (authState === 'pending') {
    return (
      <ScopedTheme theme={theme}>
        <EmbedShell>
          <EmbedWaitingHost parentOrigin={access.parentOrigin} />
        </EmbedShell>
      </ScopedTheme>
    )
  }

  if (authState === 'expired') {
    return (
      <ScopedTheme theme={theme}>
        <EmbedShell>
          <EmbedAuthError />
        </EmbedShell>
      </ScopedTheme>
    )
  }

  return (
    <ScopedTheme theme={theme}>
      <DocumentImageAccess.Provider value="host">
        <EmbedAuthorised
          access={access}
          containerRef={handleContainerRef}
          postToParent={bridge.postToParent}
          triggerSaveRef={triggerSaveRef}
        />
      </DocumentImageAccess.Provider>
    </ScopedTheme>
  )
}
