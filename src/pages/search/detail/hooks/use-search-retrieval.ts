import { useCallback } from 'react'
import { useStore } from 'zustand'
import { knowledgeAPI } from '@/api/knowledge'
import type { ChunkResult, SearchTurn } from '@/types/search'
import { withDocumentUrls } from '@/utils/reference-replacer'
import type {
  RetrievalRequest,
  SearchSession,
  SearchSessionState,
  SubmittedRetrieval,
} from './search-session'

type PerRound = 'sizes' | 'pending' | 'errors' | 'sources'

/** Sets one round's entry in one of the session's records. */
function setFor<Key extends PerRound>(
  { state }: SearchSession,
  key: Key,
  turnId: string,
  value: SearchSessionState[Key][string],
) {
  state.setState((current) => ({
    ...current,
    [key]: { ...current[key], [turnId]: value },
  }))
}

/** A round was submitted with this request; refinements start from it. */
export function registerRetrieval(
  session: SearchSession,
  turnId: string,
  request: RetrievalRequest,
) {
  session.retrievals.set(turnId, { request })
  setFor(session, 'sizes', turnId, request.size ?? 10)
}

export const captureSources = (
  session: SearchSession,
  turnId: string,
  sources: SearchSessionState['sources'][string],
) => setFor(session, 'sources', turnId, sources)

/** Refine a submitted round without generating another answer or discarding source choices. */
export function useSearchRetrieval(
  session: SearchSession,
  updateTurn: (id: string, partial: Partial<SearchTurn>) => void,
) {
  const { sizes, pending, errors, sources } = useStore(session.state)

  const refine = useCallback(
    async (
      turnId: string,
      change: { size?: number; docIds?: string[] | null },
    ) => {
      const { retrievals, state } = session
      const previous = retrievals.get(turnId)
      if (!previous) return
      previous.controller?.abort()
      const request = { ...previous.request, page: 1 }
      if (change.size !== undefined) {
        request.size = change.size
        state.setState({ resultSize: change.size })
        setFor(session, 'sizes', turnId, change.size)
      }
      if (Object.hasOwn(change, 'docIds')) request.doc_ids = change.docIds
      const own: SubmittedRetrieval = {
        request,
        controller: new AbortController(),
      }
      retrievals.set(turnId, own)
      setFor(session, 'pending', turnId, true)
      setFor(session, 'errors', turnId, false)
      try {
        // An explicit empty selection means no sources, never all sources.
        const response =
          request.doc_ids?.length === 0
            ? { chunks: [], total: 0, doc_aggs: [] }
            : await knowledgeAPI.retrievalTest.test(request, {
                signal: own.controller!.signal,
              })
        if (retrievals.get(turnId) !== own) return
        // A retry can be the first successful response for a stopped or
        // failed round. A filtered response must not narrow future choices.
        if (!request.doc_ids && !state.getState().sources[turnId]?.length)
          captureSources(session, turnId, response.doc_aggs)
        updateTurn(turnId, {
          chunks: withDocumentUrls(
            response.chunks as ChunkResult[],
            response.doc_aggs,
          ),
          total: response.total,
          docAggs: response.doc_aggs,
        })
      } catch {
        if (retrievals.get(turnId) !== own || own.controller!.signal.aborted)
          return
        // A failed refinement is not an empty result. Keep the last confirmed
        // response for retries. The view still filters it by the selected IDs.
        setFor(session, 'errors', turnId, true)
      } finally {
        if (retrievals.get(turnId) === own)
          setFor(session, 'pending', turnId, false)
      }
    },
    [session, updateTurn],
  )

  return { sizes, pending, errors, sources, refine }
}
