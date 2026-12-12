import * as React from 'react'

import { APIError } from '@/api/client'
import { knowledgeAPI } from '@/api/knowledge'

import { toRetrievalResultViewList } from '../adapters/retrieval-result'
import { DEFAULT_PAGE_SIZE, FUSION_DEFAULT_WEIGHTS } from '../constants'
import type {
  RetrievalDocAgg,
  RetrievalDocOption,
  RetrievalMetaDataFilter,
  RetrievalResultView,
  SearchConfigState,
  SearchMode,
  SearchParams,
  SearchRequestScope,
} from '../types'

interface UseSearchExecutionInput {
  kbId: string | undefined
  initialDocument?: RetrievalDocOption
  searchParams: SearchParams
  searchMode: SearchMode
  selectedLanguages: string[]
  activeMetaDataFilter: RetrievalMetaDataFilter | undefined
}

interface SearchOverride {
  question?: string
  pageSize?: number
  selectedDocIds?: string[]
  config?: Partial<
    Pick<
      SearchConfigState,
      | 'searchParams'
      | 'searchMode'
      | 'selectedLanguages'
      | 'activeMetaDataFilter'
    >
  >
}

type SearchRequest = Parameters<typeof knowledgeAPI.retrievalTest.test>[0]
export type SearchError =
  'failed' | 'access' | 'network' | 'graphScope' | 'scopeMismatch'

export interface UseSearchExecutionResult {
  query: string
  setQuery: React.Dispatch<React.SetStateAction<string>>
  isSearching: boolean
  results: RetrievalResultView[]
  totalResults: number
  docAggs: RetrievalDocAgg[]
  docOptions: RetrievalDocOption[]
  selectedDocIds: string[]
  showDocFilter: boolean
  pageSize: number
  hasSearched: boolean
  searchError: SearchError | undefined
  requestScope: SearchRequestScope | undefined
  runSearch: (override?: SearchOverride) => Promise<void>
  retrySearch: () => void
  handleSearchSubmit: () => void
  handlePageSizeChange: (size: number) => void
  handleDocFilter: (docId: string, checked: boolean) => void
  handleClearDocFilter: () => void
  handleSelectAllDocs: () => void
  toggleDocFilter: () => void
  commitConfigPageSize: (size: number) => void
}

export const useSearchExecution = ({
  kbId,
  initialDocument,
  searchParams,
  searchMode,
  selectedLanguages,
  activeMetaDataFilter,
}: UseSearchExecutionInput): UseSearchExecutionResult => {
  const [query, setQuery] = React.useState('')
  const [isSearching, setIsSearching] = React.useState(false)
  const [results, setResults] = React.useState<RetrievalResultView[]>([])
  const [totalResults, setTotalResults] = React.useState(0)
  const [docAggs, setDocAggs] = React.useState<RetrievalDocAgg[]>([])
  const [docOptions, setDocOptions] = React.useState<RetrievalDocOption[]>(
    () => (initialDocument ? [initialDocument] : []),
  )
  const [selectedDocIds, setSelectedDocIds] = React.useState<string[]>(() =>
    initialDocument ? [initialDocument.doc_id] : [],
  )
  const [showDocFilter, setShowDocFilter] = React.useState(false)
  const [pageSize, setPageSize] = React.useState(DEFAULT_PAGE_SIZE)
  const [hasSearched, setHasSearched] = React.useState(false)
  const [searchError, setSearchError] = React.useState<SearchError>()
  const [requestScope, setRequestScope] = React.useState<SearchRequestScope>()
  const pending = React.useRef<AbortController | null>(null)
  const lastRequestRef = React.useRef<SearchRequest | undefined>(undefined)
  const latestArgsRef = React.useRef({
    query,
    searchParams,
    searchMode,
    selectedLanguages,
    activeMetaDataFilter,
    pageSize,
    selectedDocIds,
  })

  React.useLayoutEffect(() => {
    latestArgsRef.current = {
      query,
      searchParams,
      searchMode,
      selectedLanguages,
      activeMetaDataFilter,
      pageSize,
      selectedDocIds,
    }
  }, [
    query,
    searchParams,
    searchMode,
    selectedLanguages,
    activeMetaDataFilter,
    pageSize,
    selectedDocIds,
  ])

  React.useEffect(
    () => () => {
      pending.current?.abort()
    },
    [kbId],
  )

  const executeRequest = React.useCallback(
    async (data: SearchRequest) => {
      pending.current?.abort()
      const controller = new AbortController()
      pending.current = controller
      const { signal } = controller
      lastRequestRef.current = data
      setRequestScope({
        question: data.question,
        docIds: [...(data.doc_ids ?? [])],
        metadata: data.meta_data_filter,
        similarityThreshold: data.similarity_threshold ?? 0,
      })
      setIsSearching(true)
      setHasSearched(true)
      setSearchError(undefined)
      // No previous hit, source or preview belongs to the new request.
      setResults([])
      setTotalResults(0)
      setDocAggs([])
      // Graph retrieval currently receives dataset IDs only and may add sources
      // outside doc_ids. Do not send a request that appears scoped but can broaden.
      if (data.use_kg && (data.doc_ids?.length || data.meta_data_filter)) {
        pending.current = null
        setSearchError('graphScope')
        setIsSearching(false)
        return
      }
      try {
        const response = await knowledgeAPI.retrievalTest.test(data, { signal })
        if (signal.aborted) return
        // A scoped test cannot present passages from a different document
        // (or dataset) as evidence for the selected source.
        if (data.doc_ids?.length) {
          const allowed = new Set(data.doc_ids)
          if (
            response.chunks.some(
              (hit) =>
                !data.kb_ids.includes(hit.kb_id) || !allowed.has(hit.doc_id),
            )
          ) {
            setSearchError('scopeMismatch')
            return
          }
        }
        setResults(toRetrievalResultViewList(response.chunks))
        setTotalResults(response.total)
        setDocAggs(response.doc_aggs)
        // Keep choices from the broader result set so another source can still be
        // selected, and zero matches never trap the user in a hidden restriction.
        setDocOptions((previous) => {
          const options = new Map<string, RetrievalDocOption>()
          if (initialDocument)
            options.set(initialDocument.doc_id, initialDocument)
          if (data.doc_ids?.length) {
            for (const doc of previous) options.set(doc.doc_id, doc)
          }
          for (const doc of response.doc_aggs) options.set(doc.doc_id, doc)
          for (const id of data.doc_ids ?? [])
            if (!options.has(id)) options.set(id, { doc_id: id, doc_name: id })
          return [...options.values()]
        })
      } catch (error) {
        if (signal.aborted) return
        setSearchError(
          error instanceof APIError &&
            ([401, 403].includes(error.status) ||
              ['109', 'UNAUTHORIZED', 'FORBIDDEN'].includes(error.code))
            ? 'access'
            : error instanceof APIError && [0, 408].includes(error.status)
              ? 'network'
              : 'failed',
        )
      } finally {
        if (!signal.aborted) {
          pending.current = null
          setIsSearching(false)
        }
      }
    },
    [initialDocument],
  )

  const runSearch = React.useCallback(
    async (override?: SearchOverride) => {
      if (!kbId) return
      const latest = latestArgsRef.current
      const question = (override?.question ?? latest.query).trim()
      if (!question) return
      const config = override?.config
      const params = config?.searchParams ?? latest.searchParams
      const mode = config?.searchMode ?? latest.searchMode
      const languages = config?.selectedLanguages ?? latest.selectedLanguages
      // Explicit undefined clears filtering when Apply switches to Disabled.
      const metadata =
        config && Object.hasOwn(config, 'activeMetaDataFilter')
          ? config.activeMetaDataFilter
          : latest.activeMetaDataFilter
      const docs = override?.selectedDocIds ?? latest.selectedDocIds
      await executeRequest({
        kb_ids: [kbId],
        question,
        ...params,
        page: 1,
        size: override?.pageSize ?? latest.pageSize,
        doc_ids: docs.length ? [...docs] : null,
        cross_languages: languages.length ? [...languages] : null,
        meta_data_filter: metadata,
        search_mode:
          mode.type === 'fusion'
            ? {
                type: 'fusion',
                weights: mode.weights || FUSION_DEFAULT_WEIGHTS,
              }
            : { ...mode },
      })
    },
    [kbId, executeRequest],
  )

  const retrySearch = React.useCallback(() => {
    if (lastRequestRef.current) void executeRequest(lastRequestRef.current)
  }, [executeRequest])

  const handleSearchSubmit = React.useCallback(() => {
    void runSearch()
  }, [runSearch])

  const handlePageSizeChange = React.useCallback(
    (size: number) => {
      latestArgsRef.current.pageSize = size
      setPageSize(size)
      if (lastRequestRef.current)
        void executeRequest({ ...lastRequestRef.current, page: 1, size })
    },
    [executeRequest],
  )

  const applyDocSelection = React.useCallback(
    (next: string[]) => {
      latestArgsRef.current.selectedDocIds = next
      setSelectedDocIds(next)
      if (lastRequestRef.current)
        void executeRequest({
          ...lastRequestRef.current,
          page: 1,
          doc_ids: next.length ? next : null,
        })
    },
    [executeRequest],
  )

  const handleDocFilter = React.useCallback(
    (docId: string, checked: boolean) => {
      const previous = latestArgsRef.current.selectedDocIds
      applyDocSelection(
        checked
          ? [...new Set([...previous, docId])]
          : previous.filter((id) => id !== docId),
      )
    },
    [applyDocSelection],
  )

  const handleClearDocFilter = React.useCallback(
    () => applyDocSelection([]),
    [applyDocSelection],
  )
  const handleSelectAllDocs = React.useCallback(() => {
    applyDocSelection(docOptions.map((doc) => doc.doc_id))
  }, [applyDocSelection, docOptions])
  const toggleDocFilter = React.useCallback(
    () => setShowDocFilter((open) => !open),
    [],
  )
  const commitConfigPageSize = React.useCallback((size: number) => {
    latestArgsRef.current.pageSize = size
    setPageSize(size)
  }, [])

  return {
    query,
    setQuery,
    isSearching,
    results,
    totalResults,
    docAggs,
    docOptions,
    selectedDocIds,
    showDocFilter,
    pageSize,
    hasSearched,
    searchError,
    requestScope,
    runSearch,
    retrySearch,
    handleSearchSubmit,
    handlePageSizeChange,
    handleDocFilter,
    handleClearDocFilter,
    handleSelectAllDocs,
    toggleDocFilter,
    commitConfigPageSize,
  }
}
