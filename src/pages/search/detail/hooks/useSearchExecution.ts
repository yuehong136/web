import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getMutationErrorNotice } from '@/lib/mutation-error-feedback'
import { conversationAPI } from '@/api/conversation'
import { knowledgeAPI } from '@/api/knowledge'
import { llmAPI } from '@/api/llm'
import { searchAPI } from '@/api/search'
import { extractReferencesFromSSEData } from '@/utils/reference-replacer'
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
import { createSearchTranscript, stopStreamingTurns } from './search-transcript'
import { useSearchRetrieval } from './use-search-retrieval'

const isRunningPhase = (phase: SearchExecutionPhase) => {
  return (
    phase === SearchExecutionPhase.RETRIEVING ||
    phase === SearchExecutionPhase.SUMMARIZING ||
    phase === SearchExecutionPhase.RELATED
  )
}

interface RawModelItem {
  id?: string
  name?: string
  llm_name?: string
  type?: string
  mdl_type?: string
  available?: boolean
  status?: string
}

interface RawProviderPayload {
  llm?: RawModelItem[]
}

export const useSearchExecution = (
  searchApp: SearchApp | null,
  appliedConfig?: SearchConfig,
) => {
  const { t } = useTranslation()
  const [phase, setPhase] = useState<SearchExecutionPhase>(
    SearchExecutionPhase.IDLE,
  )
  const abortControllerRef = useRef<AbortController | null>(null)
  const requestRevision = useRef(0)
  const scopeKey = `${searchApp?.tenant_id ?? ''}:${searchApp?.id ?? ''}`
  // The rounds live in a transcript store, one per search app, so a streamed
  // chunk renders the round it belongs to and not the page. Another app gets
  // a new, empty store in the same render that sees it: a store cannot be
  // emptied while rendering, and emptying it in an effect would first render
  // the new app with the previous app's rounds.
  const [stored, setStored] = useState(() => ({
    scopeKey,
    transcript: createSearchTranscript(),
  }))
  let scope = stored
  if (stored.scopeKey !== scopeKey) {
    scope = { scopeKey, transcript: createSearchTranscript() }
    setStored(scope)
    setPhase(SearchExecutionPhase.IDLE)
  }
  const { transcript } = scope
  const rerankModelNameByIdRef = useRef<Record<string, string>>({})
  const rerankModelMapLoadedRef = useRef(false)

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
  const retrieval = useSearchRetrieval(scopeKey, updateTurn)
  const {
    register: registerRetrieval,
    reset: resetRetrieval,
    resultSize,
    captureSources,
  } = retrieval

  useEffect(
    () => () => {
      requestRevision.current++
      abortControllerRef.current?.abort()
      abortControllerRef.current = null
      transcript.dispose()
    },
    [transcript],
  )

  const ensureRerankModelMap = useCallback(async () => {
    if (rerankModelMapLoadedRef.current) return
    const response = await llmAPI.list({ available: true })
    const modelMap: Record<string, string> = {}

    Object.values(response as Record<string, unknown>).forEach(
      (providerValue) => {
        const payload = providerValue as RawProviderPayload | RawModelItem[]
        const llmList = Array.isArray(payload) ? payload : payload?.llm || []

        llmList.forEach((model) => {
          const modelType = model.mdl_type || model.type
          if (modelType !== 'rerank') return
          if (model.available === false || model.status === '0') return

          const displayName = model.llm_name || model.name || model.id
          if (!displayName) return
          if (model.id) modelMap[model.id] = displayName
          modelMap[displayName] = displayName
        })
      },
    )

    rerankModelNameByIdRef.current = modelMap
    rerankModelMapLoadedRef.current = true
  }, [])

  const search = useCallback(
    async (query: string, options?: SearchRuntimeOptions) => {
      const effectiveConfig = appliedConfig || searchApp?.search_config
      if (!searchApp || !query.trim()) return
      if (!effectiveConfig?.kb_ids?.length) return

      const ownRevision = ++requestRevision.current
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
        transcript.setMessages(stopStreamingTurns)
      }

      const abortController = new AbortController()
      abortControllerRef.current = abortController
      const { signal } = abortController
      const ownsRequest = () =>
        requestRevision.current === ownRevision &&
        abortControllerRef.current === abortController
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
      let rerankModelName = rerankModelId
      if (rerankModelId) {
        try {
          await ensureRerankModelMap()
          rerankModelName =
            rerankModelNameByIdRef.current[rerankModelId] || rerankModelId
        } catch {
          rerankModelName = rerankModelId
        }
      }

      if (!ownsRequest()) return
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
        rerankModelName,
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
      transcript.setMessages((turns) => [...turns, newTurn])
      setPhase(SearchExecutionPhase.RETRIEVING)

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
          size: resultSize,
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
        registerRetrieval(turnId, retrievalRequest)
        const retrievalPromise = knowledgeAPI.retrievalTest
          .test(retrievalRequest, { signal })
          .then((result) => {
            if (!ownsRequest() || signal.aborted) return
            captureSources(turnId, result.doc_aggs)
            updateTurn(turnId, {
              chunks: result.chunks as ChunkResult[],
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

              // Signal passed through on purpose: the original loop did its
              // own `signal.aborted → reader.cancel() → break`, and the catch
              // below checks the aborted boolean, not the AbortError type.
              await readSSEStream<SSEEnvelope>(response, {
                signal,
                onEvent: (data) => {
                  if (!ownsRequest() || signal.aborted) return
                  const chunk = consumeStreamingAnswerChunk(streamState, data)
                  streamState = chunk.nextState
                  if (chunk.isFinal && !chunk.isDone && !streamState.failure) {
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

              if (!ownsRequest()) return
              streamState = finalizeStreamingAnswerState(streamState)
              // The end of the stream is drawn at once, not with a frame.
              writeSummary()
              // 已生成的摘要保留；失败只给固定文案，不展示后端错误原文
              const failureNotice = getStreamingAnswerFailureNotice(streamState)
              if (failureNotice) {
                failureNoticeKey = failureNotice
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
        const aborted =
          signal.aborted || (error as { name?: string })?.name === 'AbortError'
        if (aborted) {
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
    [
      appliedConfig,
      captureSources,
      registerRetrieval,
      resultSize,
      ensureRerankModelMap,
      searchApp,
      t,
      transcript,
      updateTurn,
    ],
  )

  const stop = useCallback(() => {
    requestRevision.current++
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    // Drawn at once, with the streamed text that was waiting for a frame.
    transcript.setMessages(stopStreamingTurns)
    setPhase(SearchExecutionPhase.STOPPED)
  }, [transcript])

  const clear = useCallback(() => {
    resetRetrieval()
    requestRevision.current++
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    transcript.setMessages([])
    setPhase(SearchExecutionPhase.IDLE)
  }, [resetRetrieval, transcript])

  return {
    transcript,
    phase,
    isSearching: isRunningPhase(phase),
    search,
    stop,
    clear,
    retrieval,
  }
}
