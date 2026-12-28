import { useCallback, useMemo, useState } from 'react'
import type { DocumentScope } from '@/lib/chat/document-scope'

const NONE: readonly string[] = []

/**
 * The documents the next questions of this conversation are limited to. They
 * stay until they are dropped, or another conversation is shown.
 */
export function useExploreDocuments(
  canSearch: boolean,
  datasetIds: readonly string[],
) {
  const [docIds, setDocIds] = useState(NONE)
  const clear = useCallback(() => setDocIds(NONE), [])
  const scope = useMemo<DocumentScope | null>(
    () => (canSearch ? { datasetIds, docIds, setDocIds } : null),
    [canSearch, datasetIds, docIds],
  )
  return { scope, clear }
}
