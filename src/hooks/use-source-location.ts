import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { APIError } from '@/api/client'
import { isAttachmentId } from '@/api/document-files'
import { knowledgeAPI } from '@/api/knowledge'
import { isAbortError } from '@/api/request-abort'
import { createSourceLocation } from '@/lib/knowledge/source-location'
import { documentKeys } from './use-document-request'

/** The service has answered, for example that there is no such chunk. Asking
 * again would only keep the reader waiting for the same answer. */
const isAnswer = (error: unknown) =>
  error instanceof APIError &&
  error.status >= 200 &&
  error.status < 500 &&
  error.status !== 408 &&
  error.status !== 429

/** Where a chunk stands in its document, from the ids an address carries. */
export function useSourceLocation({
  datasetId,
  documentId,
  chunkId,
}: {
  datasetId: string
  documentId: string
  chunkId: string
}) {
  // The ids become part of a request path.
  const valid = [datasetId, documentId, chunkId].every(isAttachmentId)
  const { data, isError } = useQuery({
    queryKey: documentKeys.documentChunk(documentId, datasetId, chunkId),
    queryFn: async () => {
      const { chunks } = await knowledgeAPI.document.listChunks({
        kb_id: datasetId,
        doc_id: documentId,
        id: chunkId,
      })
      return chunks.find((chunk) => chunk.chunk_id === chunkId) ?? null
    },
    enabled: valid,
    retry: (failures, error) =>
      failures < 2 && !isAnswer(error) && !isAbortError(error),
  })
  const location = useMemo(
    () =>
      data
        ? createSourceLocation({
            id: data.chunk_id,
            content: data.content_with_weight,
            positions: data.positions,
          })
        : undefined,
    [data],
  )
  // A chunk that was read once stays readable when a later refetch fails.
  return {
    location,
    unavailable: !valid || data === null || (isError && !data),
  }
}
