import { useMemo } from 'react'
import type { DocumentScope } from '@/lib/chat/document-scope'
import type { DialogApp } from '@/types/api'
import { useHomeDraft } from './use-home-drafts'

const NONE = { appId: '', docIds: [] as readonly string[] }

/**
 * The documents the next questions of this conversation are limited to, kept
 * with its draft until they are dropped. They are those of one app: choosing
 * another for a new conversation leaves them behind.
 */
export function useHomeDocuments(
  identity: string,
  draftKey: string,
  /** The app that answers, when it searches datasets. */
  app: DialogApp | undefined,
): DocumentScope | null {
  const { draft, setDraft } = useHomeDraft(
    identity,
    draftKey,
    'documents',
    NONE,
  )
  const appId = app?.id
  const datasetIds = app?.kb_ids
  const { docIds } = draft.appId === appId ? draft : NONE
  return useMemo(
    () =>
      appId && datasetIds?.length
        ? {
            datasetIds,
            docIds,
            setDocIds: (next) => setDraft({ appId, docIds: next }),
          }
        : null,
    [appId, datasetIds, docIds, setDraft],
  )
}
