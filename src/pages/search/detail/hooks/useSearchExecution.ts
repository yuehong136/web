import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import { getMutationErrorNotice } from '@/lib/mutation-error-feedback'
import { conversationAPI } from '@/api/conversation'
import { knowledgeAPI } from '@/api/knowledge'
import { searchAPI } from '@/api/search'
import {
  extractReferencesFromSSEData,
  withDocumentUrls,
} from '@/utils/reference-replacer'
import type { TranscriptWriteOptions } from '@/lib/chat/transcript-store'
import {
  assertSSEResponse,
  consumeStreamingAnswerChunk,
  createInitialStreamingAnswerState,
  finalizeStreamingAnswerState,
  getStreamingAnswerFailureNotice,
  readSSEStream,
  type SSEEnvelope,
} from '@/lib/streaming'
import {
  SearchExecutionPhase,
  SearchExecutionMode,
  SearchSourceMode,
  type ChunkResult,
  type DocAgg,
  type SearchApp,
  type SearchConfig,
  type SearchTurn,
} from '@/types/search'
import {
  buildRuntimeConfig,
  type SearchRuntimeOptions,
} from './search-runtime-config'
import {
  clearSession,
  startRun,
  stopRun,
  useSearchSession,
} from './search-session'
import { stopStreamingTurns } from './search-transcript'
import {
  captureSources,
  registerRetrieval,
  useSearchRetrieval,
} from './use-search-retrieval'

const isRunningPhase = (phase: SearchExecutionPhase) => {
  return (
    phase === SearchExecutionPhase.RETRIEVING ||
    phase === SearchExecutionPhase.SUMMARIZING ||
    phase === SearchExecutionPhase.RELATED
  )
}

export const useSearchExecution = (
  searchApp: SearchApp | null,
  appliedConfig?: SearchConfig,
) => {
  const { t } = useTranslation()
  // The rounds and the run that writes them belong to the session, one per
  // search app. A run started here goes on when the page or the app on screen
  // changes, and only ever writes to its own session.
  const session = useSearchSession(searchApp)
  const { transcript } = session
  const phase = useStore(session.state, (state) => state.phase)
  const setPhase = useCallback(
    (next: SearchExecutionPhase) => session.state.setState({ phase: next }),
    [session],
  )

  /**
   * Every write to a round. With `defer` (streamed text) it is kept at once
   * and drawn with the next frame, or by a timer where no frame comes; any
   * other write is drawn immediately, together with what was still waiting.
   */
  const updateTurn = useCallback(
    (
      turnId: string,
      partial: Partial<SearchTurn>,
      options?: TranscriptWriteOptions,
    ) =>
      transcript.setMessages(
        (turns) =>
          turns.map((turn) =>
            turn.id === turnId ? { ...turn, ...partial } : turn,
          ),
        options,
      ),
    [transcript],
  )
  const retrieval = useSearchRetrieval(session, updateTurn)

  const search = useCallback(
    async (query: string, options?: SearchRuntimeOptions) => {
      const effectiveConfig = appliedConfig || searchApp?.search_config
      if (!searchApp || !query.trim()) return
      if (!effectiveConfig?.kb_ids?.length) return

      if (session.run) transcript.setMessages(stopStreamingTurns)
      const run = startRun(session)
      const { signal } = run
      const ownsRequest = () => session.run === run
      const startedAt = Date.now()
      const executionMode =
        options?.executionMode || SearchExecutionMode.DEEP_RESEARCH
      const sourceMode = options?.sourceMode || SearchSourceMode.KNOWLEDGE_BASE

      const turnId = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const config = buildRuntimeConfig(
        effectiveConfig,
        executionMode,
        sourceMode,
      )
      const rerankModelId = config.use_rerank ? config.rerank_id || '' : ''
      const newTurn: SearchTurn = {
        id: turnId,
        query: query.trim(),
        executionMode,
        sourceMode,
        summaryEnabled: Boolean(config.summary),
        relatedEnabled: Boolean(config.related_search),
        mindmapEnabled: Boolean(config.query_mindmap),
        rerankEnabled: Boolean(config.use_rerank),
        rerankModelId,
        // The name is only needed in Settings. Do not block submission or
        // cancellation on a model inventory request.
        rerankModelName: '',
        kbIdsSnapshot: [...config.kb_ids],
        summary: '',
        summaryReferences: [],
        thinking: '',
        isStreaming: true,
        chunks: [],
        docAggs: [],
        relatedQuestions: [],
        total: 0,
        phase: SearchExecutionPhase.RETRIEVING,
      }
      // A new round opens alone.
      session.state.setState({
        expanded: {},
        phase: SearchExecutionPhase.RETRIEVING,
      })
      transcript.setMessages((turns) => [...turns, newTurn])

      let failureNoticeKey: string | undefined
      try {
        const rawMetaDataFilter = config.meta_data_filter
        const metaDataFilter =
          rawMetaDataFilter?.method === 'auto'
            ? { method: 'auto' as const }
            : rawMetaDataFilter?.method === 'semi_auto' &&
                rawMetaDataFilter.semi_auto?.length
              ? {
                  method: 'semi_auto' as const,
                  semi_auto: rawMetaDataFilter.semi_auto,
                }
              : rawMetaDataFilter?.method === 'manual' &&
                  rawMetaDataFilter.manual?.length
                ? {
                    method: 'manual' as const,
                    logic: rawMetaDataFilter.logic || 'and',
                    manual: rawMetaDataFilter.manual.map((item) => ({
                      key: item.key,
                      op: item.op,
                      value: item.value,
                    })),
                  }
                : undefined

        const retrievalRequest = {
          kb_ids: config.kb_ids,
          question: query.trim(),
          page: 1,
          size: session.state.getState().resultSize,
          top_k: config.top_k,
          search_id: searchApp.id,
          doc_ids: options?.docIds?.length ? options.docIds : null,
          similarity_threshold: config.similarity_threshold,
          vector_similarity_weight: config.vector_similarity_weight,
          use_kg: config.use_kg,
          rerank_id: config.use_rerank ? config.rerank_id || null : null,
          highlight: true,
          keyword: true,
          cross_languages: config.cross_languages?.length
            ? config.cross_languages
            : null,
          meta_data_filter: metaDataFilter,
          reference_metadata: config.reference_metadata,
        }
        registerRetrieval(session, turnId, retrievalRequest)
        const retrievalPromise = knowledgeAPI.retrievalTest
          .test(retrievalRequest, { signal })
          .then((result) => {
            if (!ownsRequest() || signal.aborted) return
            captureSources(session, turnId, result.doc_aggs)
            updateTurn(turnId, {
              chunks: withDocumentUrls(
                result.chunks as ChunkResult[],
                result.doc_aggs,
              ),
              docAggs: result.doc_aggs as DocAgg[],
              total: result.total,
              phase: config.summary
                ? SearchExecutionPhase.SUMMARIZING
                : config.related_search
                  ? SearchExecutionPhase.RELATED
                  : SearchExecutionPhase.COMPLETE,
            })
          })

        const summaryPromise = config.summary
          ? (async () => {
              setPhase(SearchExecutionPhase.SUMMARIZING)

              const response = await searchAPI.askStream({
                question: query.trim(),
                kb_ids: config.kb_ids,
                search_id: searchApp.id,
                reference_metadata: config.reference_metadata,
                signal,
              })

              await assertSSEResponse(response)

              let streamState = createInitialStreamingAnswerState()
              const writeSummary = (options?: TranscriptWriteOptions) =>
                updateTurn(
                  turnId,
                  {
                    summary: streamState.content,
                    thinking: streamState.thinking,
                    phase: SearchExecutionPhase.SUMMARIZING,
                  },
                  options,
                )

              try {
                await readSSEStream<SSEEnvelope>(response, {
                  signal,
                  onEvent: (data) => {
                    if (!ownsRequest() || signal.aborted) return
                    const chunk = consumeStreamingAnswerChunk(
                      streamState,
                      data,
                      { textMode: 'rest' },
                    )
                    streamState = chunk.nextState
                    if (
                      chunk.isFinal &&
                      !chunk.isDone &&
                      !streamState.failure
                    ) {
                      updateTurn(turnId, {
                        summaryReferences: extractReferencesFromSSEData(
                          chunk.payload,
                        ),
                      })
                    }
                    if (chunk.isDone || chunk.isFinal) {
                      streamState = finalizeStreamingAnswerState(streamState)
                    }

                    // Several chunks inside one frame are drawn once.
                    writeSummary({ defer: true })
                  },
                })
              } catch (error) {
                if (!ownsRequest() || signal.aborted) return
                // A transport failure cannot change a terminal frame that
                // was already received. Otherwise keep the partial answer.
                if (streamState.phase === 'streaming') {
                  failureNoticeKey = 'chat.stream.interrupted'
                  throw error
                }
              }

              if (!ownsRequest() || signal.aborted) return
              streamState = finalizeStreamingAnswerState(streamState)
              // The end of the stream is drawn at once, not with a frame.
              writeSummary()
              // final:true can supply citations, but only data:true confirms
              // completion. EOF without it must not start follow-up generation.
              if (streamState.phase !== 'completed') {
                failureNoticeKey =
                  getStreamingAnswerFailureNotice(streamState) ??
                  'chat.stream.interrupted'
                throw new Error('Summary stream did not complete')
              }
            })()
          : Promise.resolve()

        const settledResults = await Promise.allSettled([
          retrievalPromise,
          summaryPromise,
        ])
        if (!ownsRequest()) return
        const rejectedResult = settledResults.find(
          (result): result is PromiseRejectedResult =>
            result.status === 'rejected',
        )
        if (rejectedResult) {
          throw rejectedResult.reason
        }

        if (signal.aborted) {
          updateTurn(turnId, {
            isStreaming: false,
            phase: SearchExecutionPhase.STOPPED,
            latencyMs: Date.now() - startedAt,
          })
          setPhase(SearchExecutionPhase.STOPPED)
          return
        }

        if (config.related_search) {
          setPhase(SearchExecutionPhase.RELATED)
          updateTurn(turnId, { phase: SearchExecutionPhase.RELATED })
          try {
            const related = await conversationAPI.generateRelatedQuestions({
              question: query.trim(),
              search_id: searchApp.id,
            })

            if (ownsRequest() && !signal.aborted) {
              updateTurn(turnId, {
                relatedQuestions: related?.slice(0, 5) ?? [],
              })
            }
          } catch {
            // Non-critical failure.
          }
        }

        if (!ownsRequest() || signal.aborted) return
        updateTurn(turnId, {
          isStreaming: false,
          phase: SearchExecutionPhase.COMPLETE,
          latencyMs: Date.now() - startedAt,
        })
        setPhase(SearchExecutionPhase.COMPLETE)
      } catch (error: unknown) {
        if (!ownsRequest()) return
        if (signal.aborted) {
          updateTurn(turnId, {
            isStreaming: false,
            phase: SearchExecutionPhase.STOPPED,
            latencyMs: Date.now() - startedAt,
          })
          setPhase(SearchExecutionPhase.STOPPED)
          return
        }

        updateTurn(turnId, {
          isStreaming: false,
          phase: SearchExecutionPhase.ERROR,
          latencyMs: Date.now() - startedAt,
          errorMessageKey:
            failureNoticeKey ??
            getMutationErrorNotice(error)?.messageKey ??
            'searchPage.workspace.failed',
          errorMessage: t(
            failureNoticeKey ??
              getMutationErrorNotice(error)?.messageKey ??
              'searchPage.workspace.failed',
          ),
        })
        setPhase(SearchExecutionPhase.ERROR)
      }
    },
    [appliedConfig, searchApp, session, setPhase, t, transcript, updateTurn],
  )

  const stop = useCallback(() => {
    stopRun(session)
    // Drawn at once, with the streamed text that was waiting for a frame.
    transcript.setMessages(stopStreamingTurns)
    setPhase(SearchExecutionPhase.STOPPED)
  }, [session, setPhase, transcript])

  const clear = useCallback(() => clearSession(session), [session])

  return {
    session,
    transcript,
    phase,
    isSearching: isRunningPhase(phase),
    search,
    stop,
    clear,
    retrieval,
  }
}
