import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import {
  useFetchDocumentFilter,
  useFetchDocumentList,
} from '@/hooks/use-document-request'
import type { DocumentFilter } from '@/types/api'
import type { DocumentListState, FilterValue, SortConfig } from '../types'
import {
  DEFAULT_PAGE_SIZE,
  EMPTY_METADATA_FIELD,
  SEARCH_DEBOUNCE_MS,
  TaskStatus,
} from '../constants'
import {
  isSameFilterValue,
  sanitizeFilterValueByCollections,
  useFilterCollections,
} from './use-document-filters'

export function useDocumentListState(): DocumentListState {
  const { id: kbId } = useParams<{ id: string }>()
  const [searchKeywords, setSearchKeywords] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [sortConfig, setSortConfig] = useState<SortConfig>({
    orderby: 'create_time',
    desc: true,
  })
  const [filterValue, setFilterValue] = useState<FilterValue>({
    type: [],
    run: [],
    metadata: {},
  })
  const [selectedDocs, setSelectedDocs] = useState<Set<string>>(new Set())
  const debouncedKeywords = useDebouncedValue(
    searchKeywords,
    SEARCH_DEBOUNCE_MS,
  )

  const documentFilter = useMemo((): DocumentFilter => {
    const typeValues = (filterValue.type as string[]) || []
    const rawRunValues = (filterValue.run as string[]) || []
    const metadataValues =
      (filterValue.metadata as Record<string, string[]>) || {}

    const returnEmptyMetadata = rawRunValues.includes(EMPTY_METADATA_FIELD)
    const runValues = rawRunValues.filter(
      (value) => value !== EMPTY_METADATA_FIELD,
    )

    return {
      suffix: typeValues.length > 0 ? typeValues : undefined,
      run_status: runValues.length > 0 ? runValues : undefined,
      metadata:
        Object.keys(metadataValues).length > 0 ? metadataValues : undefined,
      return_empty_metadata: returnEmptyMetadata || undefined,
    }
  }, [filterValue])

  const request = useMemo(
    () => ({
      knowledgeBaseId: kbId,
      page,
      page_size: pageSize,
      keywords: debouncedKeywords,
      orderby: sortConfig.orderby,
      desc: sortConfig.desc,
      filter_params: documentFilter,
      enableSmartPolling: true,
    }),
    [kbId, page, pageSize, debouncedKeywords, sortConfig, documentFilter],
  )
  const { documents, total, isLoading, isFetching, isError, refetch } =
    useFetchDocumentList(request)

  const {
    filterOptions,
    isLoading: filterOptionsLoading,
    refetch: refreshFilterOptions,
  } = useFetchDocumentFilter(kbId, debouncedKeywords)
  const filterCollections = useFilterCollections(
    filterOptions,
    filterValue.run,
    debouncedKeywords ? filterValue : undefined,
  )

  // The document list polls during parsing. Refresh the current facets only
  // when a running row leaves that state, including a filtered-out completion.
  const previousRunning = useRef<{
    request: typeof request
    ids: string[]
  }>(undefined)
  useEffect(() => {
    if (isLoading || isError) return
    const ids = documents
      .filter((doc) => doc.run === TaskStatus.RUNNING)
      .map((doc) => doc.id)
    const previous = previousRunning.current
    previousRunning.current = { request, ids }
    if (
      previous?.request === request &&
      previous.ids.some((id) => !ids.includes(id))
    ) {
      void refreshFilterOptions()
    }
  }, [request, documents, isLoading, isError, refreshFilterOptions])

  // A search result cannot establish that a selected value disappeared
  // from the whole dataset. Never silently broaden an empty search.
  if (filterOptions && !debouncedKeywords) {
    const next = sanitizeFilterValueByCollections(
      filterValue,
      filterCollections,
    )
    if (!isSameFilterValue(filterValue, next)) {
      setFilterValue(next)
      setSelectedDocs(new Set())
      setPage(1)
    }
  }

  const filterCount = useMemo(() => {
    return typeof filterValue === 'object' && filterValue !== null
      ? Object.values(filterValue).reduce((pre, cur) => {
          if (Array.isArray(cur)) {
            return pre + cur.length
          }
          if (typeof cur === 'object') {
            return (
              pre +
              Object.values(cur).reduce((innerPre, innerCur) => {
                return innerPre + (innerCur?.length || 0)
              }, 0)
            )
          }
          return pre
        }, 0)
      : 0
  }, [filterValue])

  const hasActiveFilters = filterCount > 0 || searchKeywords.trim() !== ''
  const selectedDocuments = useMemo(() => {
    return documents.filter((doc) => selectedDocs.has(doc.id))
  }, [documents, selectedDocs])

  const allSelected =
    documents.length > 0 && selectedDocuments.length === documents.length

  const selectDoc = useCallback((docId: string, checked: boolean) => {
    setSelectedDocs((prev) => {
      const newSet = new Set(prev)
      if (checked) {
        newSet.add(docId)
      } else {
        newSet.delete(docId)
      }
      return newSet
    })
  }, [])

  const selectAll = useCallback(
    (checked: boolean) => {
      if (checked) {
        setSelectedDocs(new Set(documents.map((doc) => doc.id)))
      } else {
        setSelectedDocs(new Set())
      }
    },
    [documents],
  )

  const removeSelectedDocs = useCallback((ids: string[]) => {
    setSelectedDocs((previous) => {
      const next = new Set(previous)
      ids.forEach((id) => next.delete(id))
      return next
    })
  }, [])

  const clearSelection = useCallback(() => {
    setSelectedDocs(new Set())
  }, [])

  const clearAllFilters = useCallback(() => {
    setFilterValue({
      type: [],
      run: [],
      metadata: {},
    })
    setSearchKeywords('')
    clearSelection()
    setPage(1)
  }, [clearSelection])

  // Bulk operations must describe the rows the user can still see.
  const handleSetFilterValue = useCallback(
    (value: FilterValue) => {
      setFilterValue(value)
      clearSelection()
      setPage(1)
    },
    [clearSelection],
  )

  const handleSetSearchKeywords = useCallback(
    (keywords: string) => {
      setSearchKeywords(keywords)
      clearSelection()
      setPage(1)
    },
    [clearSelection],
  )

  return {
    documents,
    total,
    isLoading,
    isFetching,
    isError,
    filterOptions,
    filterCollections,
    filterOptionsLoading,
    searchKeywords,
    debouncedKeywords,
    filterValue,
    sortConfig,
    selectedDocs,
    page,
    pageSize,
    filterCount,
    hasActiveFilters,
    allSelected,
    selectedDocuments,
    setSearchKeywords: handleSetSearchKeywords,
    setFilterValue: handleSetFilterValue,
    setSortConfig: (next) => {
      clearSelection()
      setSortConfig(next)
      setPage(1)
    },
    setPage: (next) => {
      clearSelection()
      setPage(next)
    },
    setPageSize: (next) => {
      clearSelection()
      setPageSize(next)
      setPage(1)
    },
    selectDoc,
    selectAll,
    clearSelection,
    removeSelectedDocs,
    clearAllFilters,
    refreshFilterOptions,
    refetch,
  }
}
