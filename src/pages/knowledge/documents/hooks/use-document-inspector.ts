import { useCallback, useState } from 'react'
import type { Document } from '@/types/api'
import { TaskStatus, useDocumentsByIds } from '@/hooks/use-document-request'

const POLL_INTERVAL_MS = 5000

/** The inspector can outlive the row that opened it after a search or page change. */
export function useDocumentInspector(datasetId: string, documents: Document[]) {
  const [selected, setSelected] = useState<Document | null>(null)
  const fallback = selected
    ? (documents.find((doc) => doc.id === selected.id) ?? selected)
    : null
  const current = (docs?: Document[]) => {
    const detail = docs?.find(
      (doc) => doc.id === selected?.id && doc.kb_id === datasetId,
    )
    if (!detail || !fallback || detail.update_time < fallback.update_time)
      return fallback
    return detail
  }
  const query = useDocumentsByIds(datasetId, selected ? [selected.id] : [], {
    enabled: selected !== null,
    refetchInterval: (docs) => {
      const status = current(docs)?.run
      return !status ||
        status === TaskStatus.DONE ||
        status === TaskStatus.FAIL ||
        status === TaskStatus.CANCEL
        ? false
        : POLL_INTERVAL_MS
    },
  })
  const live = query.isFetchedAfterMount ? current(query.data) : fallback

  const openDocument = useCallback((doc: Document) => setSelected(doc), [])
  const close = useCallback(() => setSelected(null), [])
  /** Tells the panel what changed about a document the list may not show. */
  const updateDocument = useCallback(
    (id: string, change: Partial<Document>) =>
      setSelected((current) =>
        current?.id === id ? { ...current, ...change } : current,
      ),
    [],
  )
  const closeIfShowing = useCallback(
    (ids: string[]) =>
      setSelected((current) =>
        current && ids.includes(current.id) ? null : current,
      ),
    [],
  )

  return {
    document: live,
    open: live !== null,
    openDocument,
    updateDocument,
    close,
    closeIfShowing,
  }
}

export type DocumentInspectorState = ReturnType<typeof useDocumentInspector>
