import { useEffect } from 'react'
import { clearConversation } from '../session/threads'
import type { HomeSession } from '../session/home-session'

/** Shows `target` unless the session already does; returning to Home finds it. */
function syncSelection(
  session: HomeSession,
  scope: string,
  target: string | null,
  loadHistory: (id: string) => Promise<void>,
) {
  const { synced } = session
  if (synced?.scope === scope && synced.target === target) return
  session.synced = { scope, target }
  clearConversation(session)
  if (target) void loadHistory(target)
}

/**
 * Keeps the session on the selected app and conversation. Another app,
 * another conversation or another identity ends what was shown; leaving Home
 * does not.
 */
export function useHomeScope({
  session,
  identity,
  appId,
  selectedConversationId,
  loadHistory,
}: {
  session: HomeSession
  identity: string
  appId?: string
  selectedConversationId?: string | null
  loadHistory: (id: string) => Promise<void>
}) {
  const scopeKey = `${identity}|${appId ?? ''}`
  useEffect(() => {
    // The session of another identity is about to be replaced.
    if (session.identity !== identity) return
    syncSelection(
      session,
      scopeKey,
      selectedConversationId ?? null,
      loadHistory,
    )
  }, [session, identity, scopeKey, selectedConversationId, loadHistory])
  return scopeKey
}
