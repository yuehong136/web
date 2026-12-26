import { useQuery } from '@tanstack/react-query'
import { APIError } from '@/api/client'
import { knowledgeAPI } from '@/api/knowledge'
import { documentKeys } from '@/hooks/use-document-request'

/** How the service answers for a chunk that is not in the document. */
const isMissing = (error: unknown) =>
  error instanceof APIError && error.code === '102'

/**
 * Whether a chunk that has left the list has left the document as well. The
 * list cannot tell: after a refresh the chunk may stand on another page. Asked
 * only while there is something to lose.
 */
export function useChunkGone({
  kbId = '',
  docId = '',
  chunkId = '',
  ask,
}: {
  kbId: string | undefined
  docId: string | undefined
  chunkId: string | undefined
  ask: boolean
}) {
  const { data: exists } = useQuery({
    queryKey: [
      ...documentKeys.documentChunk(docId, kbId, chunkId),
      'exists',
    ] as const,
    // Asked again together with the list.
    meta: { kbId, docId },
    queryFn: async () => {
      try {
        const { chunks } = await knowledgeAPI.document.listChunks({
          kb_id: kbId,
          doc_id: docId,
          id: chunkId,
        })
        return chunks.some((chunk) => chunk.chunk_id === chunkId)
      } catch (error) {
        if (isMissing(error)) return false
        throw error
      }
    },
    enabled: ask,
    staleTime: 0,
    gcTime: 0,
  })
  return exists === false
}
