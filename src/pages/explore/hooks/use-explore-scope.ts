import { useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { ROUTES } from '@/constants'
import { useDialogAppById, useDialogApps } from '@/hooks/use-dialog-apps'
import {
  conversationFailure,
  type ConversationFailure,
} from '@/lib/chat/conversation-failure'
import { useConversationAddress } from '@/lib/conversation-address'
import { requestOwner } from '@/lib/request-identity'
import { useAuthStore } from '@/stores/auth'

/**
 * The app the address names, or the first one, and the workspace it is used
 * in. The reader's own steps from one app or conversation to another are taken
 * inside the workspace. When the app, its owner or the account changes under
 * the reader instead, a new workspace takes over: the draft, the queue, the
 * files and the chats of the old one are not for the new one.
 */
export function useExploreScope() {
  const identity = useAuthStore(requestOwner)
  const { key: entry } = useLocation()
  const [params] = useSearchParams()
  const { appId, isBroken } = useConversationAddress(ROUTES.EXPLORE)
  const isMarket = !appId && params.get('view') === 'market'
  const apps = useDialogApps()
  const named = useDialogAppById(appId)
  const [comparedIn, setComparedIn] = useState<string>()
  const [settingsPanelOpen, setSettingsPanelOpen] = useState(false)

  // The first app is chosen once for each visit, or none: a list that is read
  // again may have another order, or an app where there was none.
  const isFirst = !appId && !isMarket && !isBroken
  const pending = isFirst && apps.isLoading
  const [start, setStart] = useState<{ entry: string; app: string }>()
  const chosen = start?.entry === entry ? start.app : undefined
  const active = apps.data.filter((app) => app.status === '1')
  const first =
    isFirst && chosen !== ''
      ? (active.find((app) => app.id === chosen) ?? active[0])
      : undefined
  if (isFirst && !pending && !apps.error && chosen !== (first?.id ?? ''))
    setStart({ entry, app: first?.id ?? '' })

  const app = appId ? named.app : first
  const selectedApp = appId ?? app?.id ?? ''
  const owner = selectedApp
    ? app?.tenant_id || null
    : apps.isLoading
      ? null
      : undefined

  const [held, setHeld] = useState({
    workspace: 0,
    identity,
    entry,
    pending,
    selectedApp,
    owner,
  })
  const isSameApp = held.selectedApp === selectedApp
  // While an app is read again its owner is only not known.
  const knownOwner = owner ?? (isSameApp ? held.owner : owner)
  const isExchanged =
    held.identity !== identity ||
    (isSameApp
      ? !!held.owner && held.owner !== knownOwner
      : held.entry === entry && !held.pending)
  if (
    isExchanged ||
    !isSameApp ||
    held.entry !== entry ||
    held.pending !== pending ||
    held.owner !== knownOwner
  )
    setHeld({
      workspace: held.workspace + (isExchanged ? 1 : 0),
      identity,
      entry,
      pending,
      selectedApp,
      owner: knownOwner,
    })

  const appFailure: ConversationFailure | null = isBroken
    ? 'missing'
    : named.error && conversationFailure(named.error)
  return {
    workspace: held.workspace,
    apps,
    /** The selected app, once it has been read. */
    app,
    selectedApp,
    owner,
    /** The first app is not known yet. */
    pending,
    isMarket,
    appFailure,
    readApp: named.refetch,
    /** Models are compared on top of one visit; Back leaves them too. */
    comparing: comparedIn === entry,
    setComparing: (open: boolean) => setComparedIn(open ? entry : undefined),
    settingsPanelOpen,
    setSettingsPanelOpen,
  }
}
