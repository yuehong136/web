import { useQueryClient } from '@tanstack/react-query'
import { useLocation } from 'react-router-dom'
import { documentKeys } from '@/hooks/use-document-request'
import type { Document } from '@/types/api'
import type { RetrievalDocOption } from '../types'

/**
 * The Inspector passes only IDs in navigation state. Resolve the display name
 * from this base's cache. A reload may lose that label, never the restriction.
 */
export function useDocumentSource(
  kbId?: string,
): RetrievalDocOption | undefined {
  const { state } = useLocation()
  const client = useQueryClient()
  const source: unknown = state?.retrievalSource
  if (
    !kbId ||
    !source ||
    typeof source !== 'object' ||
    !('kbId' in source) ||
    source.kbId !== kbId ||
    !('docId' in source) ||
    typeof source.docId !== 'string' ||
    !source.docId.trim()
  )
    return
  const docId = source.docId
  const pages = client.getQueriesData<{ docs: Document[] }>({
    queryKey: documentKeys.datasetLists(kbId),
  })
  for (const [, data] of pages) {
    const doc = data?.docs.find(
      (item) => item.id === docId && item.kb_id === kbId,
    )
    if (doc?.name) return { doc_id: docId, doc_name: doc.name }
  }
  return { doc_id: docId, doc_name: docId }
}
