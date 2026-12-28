import { createContext, useState } from 'react'
import { useAuthStore } from '@/stores/auth'
import type { RequestIdentity } from '@/lib/request-identity'
import type { RetrievalDepth } from '@/api/conversation'
import type { DialogApp } from '@/types/api'

/** The chat service enters retrieval only for a knowledge prompt. */
export function hasKnowledgeSearch(
  app?: DialogApp | null,
  saved?: { kbIds: string[]; systemPrompt: string },
) {
  if (
    !app ||
    (app.status && app.status !== '1') ||
    !(saved?.kbIds ?? app.kb_ids)?.length
  )
    return false
  const prompt = app.prompt_config
  return Boolean(
    (saved?.systemPrompt ?? prompt?.system)?.includes('{knowledge}') ||
    prompt?.parameters?.some(({ key }) => key === 'knowledge'),
  )
}

/**
 * A saved app preference (including false) belongs to the server.
 * null explicitly follows the app. A queued or edited question has its own
 * choice and never replaces the default for the next new question.
 */
export function requestedDepth(
  enabled: boolean,
  appPreference?: boolean,
  choice?: RetrievalDepth | null,
  pinned?: RetrievalDepth | null,
): RetrievalDepth | undefined {
  const depth = choice === undefined ? pinned : choice
  if (!enabled || depth === null) return
  if (depth !== undefined) return depth
  return appPreference == null ? 1 : undefined
}

type Depth = RetrievalDepth | null | undefined
interface Preference {
  value: Depth
  save: (depth: Depth) => boolean
}

export const DepthPreference = createContext<Preference | null>(null)

export function depthStorageKey(
  {
    user,
    tenant,
    isAuthenticated,
  }: Pick<RequestIdentity, 'user' | 'tenant' | 'isAuthenticated'>,
  app?: Pick<DialogApp, 'id' | 'tenant_id' | 'status'> | null,
) {
  if (
    !isAuthenticated ||
    !user?.id ||
    !user.tenant_id ||
    !app?.id ||
    !app.tenant_id ||
    app.status !== '1'
  )
    return
  // A shared app belongs to its own tenant, distinct from the viewer's.
  return (
    'search-depth:' +
    JSON.stringify([
      user.id,
      user.tenant_id,
      tenant?.id || user.tenant_id,
      app.tenant_id,
      app.id,
    ])
  )
}

export function readDepth(key?: string): Depth {
  if (!key || typeof window === 'undefined') return
  try {
    const raw = window.localStorage.getItem(key)
    if (raw === 'inherit') return null
    if (raw && /^[0-4]$/.test(raw)) return Number(raw) as RetrievalDepth
  } catch {
    // Browsers may block local storage. One-question changes still work.
  }
  return undefined
}

/** Only a deliberate pin writes a default. A new scope is read before the
 * composer or the sender can use the previous account's selection. */
export function useDepthPreference(app?: DialogApp | null): Preference | null {
  const key = useAuthStore((state) => depthStorageKey(state, app))
  const [saved, setSaved] = useState(() => ({ key, value: readDepth(key) }))
  if (key !== saved.key) {
    setSaved({ key, value: readDepth(key) })
    return null
  }
  if (!key) return null
  return {
    value: saved.value,
    save(value) {
      try {
        if (value === undefined) window.localStorage.removeItem(key)
        else
          window.localStorage.setItem(
            key,
            value === null ? 'inherit' : String(value),
          )
      } catch {
        return false
      }
      setSaved({ key, value })
      return true
    },
  }
}

/** Resolve an app's local draft independently from its saved model settings. */
export function useAppDepth(
  app: DialogApp | null | undefined,
  {
    saved,
    reasoning,
  }: {
    saved: { kbIds: string[]; systemPrompt: string }
    reasoning?: boolean
  },
) {
  const [depth, chooseDepth] = useState<RetrievalDepth | null>()
  const canSearch = hasKnowledgeSearch(app, saved)
  const preference = useDepthPreference(canSearch ? app : null)
  return {
    canSearch,
    chooseDepth,
    preference,
    defaultDepth: requestedDepth(canSearch, reasoning),
    retrievalDepth: requestedDepth(
      canSearch,
      reasoning,
      depth,
      preference?.value,
    ),
  }
}
