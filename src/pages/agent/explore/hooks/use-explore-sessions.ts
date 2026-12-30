import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useDeleteAgentSession,
  useFetchAgentSessions,
} from '@/hooks/use-agent-request'
import { toast } from '@/lib/toast'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import type { AgentSession } from '@/types/agent'
import {
  createDefaultExploreSessionParams,
  createTemporaryExploreSession,
  selectNextSessionIdAfterDelete,
} from '../utils'
import type { ExploreSession, ExploreSessionListParams } from '../types'

export function useExploreSessions({
  canvasId,
  sessionId,
  isNew,
  onSelectSession,
}: {
  canvasId: string
  sessionId: string
  isNew: boolean
  onSelectSession: (sessionId?: string, isNew?: boolean) => void
}) {
  const { t } = useTranslation()
  const selectionRef = useRef({ canvasId, sessionId, isNew })
  useLayoutEffect(() => {
    selectionRef.current = { canvasId, sessionId, isNew }
  }, [canvasId, sessionId, isNew])
  const [params, setParams] = useState<ExploreSessionListParams>(
    createDefaultExploreSessionParams,
  )
  const debouncedKeywords = useDebouncedValue(params.keywords || '', 250)
  const sessionsQuery = useFetchAgentSessions(canvasId, {
    ...params,
    keywords: params.keywords ? debouncedKeywords : '',
  })
  const { deleteAgentSession, isLoading: deleting } =
    useDeleteAgentSession(canvasId)
  const [temporarySession, setTemporarySession] =
    useState<ExploreSession | null>(null)

  const [deleted, setDeleted] = useState<ReadonlySet<string>>(new Set())
  const sessions = useMemo(() => {
    const seen = new Set<string>()
    const serverSessions = sessionsQuery.data.sessions.filter(({ id }) => {
      if (!id || seen.has(id) || deleted.has(`${canvasId}/${id}`)) return false
      seen.add(id)
      return true
    })
    if (!temporarySession || !isNew || sessionId) {
      return serverSessions
    }
    return [temporarySession, ...serverSessions]
  }, [
    canvasId,
    deleted,
    isNew,
    sessionId,
    sessionsQuery.data.sessions,
    temporarySession,
  ])

  const updateParams = useCallback(
    (patch: Partial<ExploreSessionListParams>) => {
      setParams((previous) => ({
        ...previous,
        ...patch,
        page: patch.page ?? 1,
      }))
    },
    [],
  )

  const handleCreateTemporarySession = useCallback(() => {
    const nextSession = createTemporaryExploreSession()
    setTemporarySession(nextSession)
    onSelectSession(undefined, true)
  }, [onSelectSession])

  const clearTemporarySession = useCallback(() => {
    setTemporarySession(null)
  }, [])

  const handleDeleteSession = useCallback(
    async (target: AgentSession) => {
      if (!target.id) {
        return
      }

      if ((target as ExploreSession).isTemporary) {
        setTemporarySession(null)
        onSelectSession(undefined, false)
        return
      }

      try {
        await deleteAgentSession(target.id)
        setDeleted((ids) => new Set(ids).add(`${canvasId}/${target.id}`))
        if (selectionRef.current.canvasId !== canvasId) return
        if (
          !selectionRef.current.isNew &&
          selectionRef.current.sessionId === target.id
        ) {
          const nextSessionId = selectNextSessionIdAfterDelete(
            sessions.filter((session) => !session.isTemporary),
            target.id,
          )
          onSelectSession(nextSessionId || undefined, false)
        }
        void sessionsQuery.refetch()
        toast.success(t('agent.explore.sessionDeleted'))
      } catch {
        toast.error(t('agent.runtime.deleteSessionFailed'))
      }
    },
    [canvasId, deleteAgentSession, onSelectSession, sessions, sessionsQuery, t],
  )

  return {
    sessions,
    params,
    total: sessionsQuery.data.total,
    isLoading: sessionsQuery.isLoading,
    isError: sessionsQuery.isError,
    error: sessionsQuery.error,
    deleting,
    updateParams,
    refetch: sessionsQuery.refetch,
    handleCreateTemporarySession,
    handleDeleteSession,
    clearTemporarySession,
  }
}
