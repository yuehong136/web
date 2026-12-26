import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import {
  useFetchDocumentFilter,
  useFetchDocumentList,
} from '@/hooks/use-document-request'
import type { DocumentFilter } from '@/types/api'
import type { DocumentListState, FilterValue } from '../types'
import {
  EMPTY_METADATA_FIELD,
  SEARCH_DEBOUNCE_MS,
  TaskStatus,
} from '../constants'
import {
  DOCUMENT_SORTS,
  readDocumentListParams,
  readMetadataFilter,
  writeDocumentListParams,
  writeMetadataFilter,
  type DocumentListParams,
} from './document-list-params'
import {
  isSameFilterValue,
  sanitizeFilterValueByCollections,
  useFilterCollections,
} from './use-document-filters'

const NO_IDS: ReadonlySet<string> = new Set()
const NO_FILTERS = { type: [], run: [], metadata: {} }

const listOf = (value: FilterValue[string]) =>
  Array.isArray(value) ? value : []
const fieldsOf = (value: FilterValue[string]) =>
  value && !Array.isArray(value) ? value : {}

/**
 * The documents page's list. The address holds what is being looked at, so
 * back, reload and a copied link show the same rows; the selection belongs to
 * exactly one such view.
 */
export function useDocumentListState(): DocumentListState {
  const { id: kbId } = useParams<{ id: string }>()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const params = useMemo(
    () => readDocumentListParams(searchParams),
    [searchParams],
  )
  const metadata = useMemo(
    () => readMetadataFilter(location.state),
    [location.state],
  )

  const update = useCallback(
    (
      change: Partial<DocumentListParams> & {
        metadata?: Record<string, string[]>
      },
      replace = false,
    ) => {
      const { metadata: nextMetadata = metadata, ...list } = change
      const next = writeDocumentListParams(searchParams, { ...params, ...list })
      const current = writeDocumentListParams(searchParams, params)
      if (nextMetadata === metadata && next.toString() === current.toString())
        return
      setSearchParams(next, {
        replace,
        preventScrollReset: true,
        state: writeMetadataFilter(location.state, nextMetadata),
      })
    },
    [location.state, metadata, params, searchParams, setSearchParams],
  )

  // The search box runs ahead of the address. `sent` is the text this page
  // wrote itself: when it arrives, what has been typed since stays; any other
  // change of the address (back, forward, a link) replaces the text.
  const [draft, setDraft] = useState<{
    text: string
    seen: string
    sent?: string
  }>({ text: params.keywords, seen: params.keywords })
  if (draft.seen !== params.keywords) {
    setDraft({
      text: draft.sent === params.keywords ? draft.text : params.keywords,
      seen: params.keywords,
    })
  }
  const [composing, setComposing] = useState(false)
  const keywords = draft.text.trim()
  // Half-composed text is not a search yet, so it does not put the rows aside.
  const typing = !composing && keywords !== params.keywords
  useEffect(() => {
    if (!typing) return
    const timer = setTimeout(() => {
      setDraft((current) => ({ ...current, sent: keywords }))
      update({ keywords, page: 1 }, true)
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [typing, keywords, update])

  const {
    filterOptions,
    isLoading: filterOptionsLoading,
    refetch: refreshFilterOptions,
  } = useFetchDocumentFilter(kbId, params.keywords)
  const requestedFilter = useMemo<FilterValue>(
    () => ({ type: params.type, run: params.run, metadata }),
    [params, metadata],
  )
  const filterCollections = useFilterCollections(
    filterOptions,
    params.run,
    params.keywords ? requestedFilter : undefined,
  )
  // A value the knowledge base no longer has is left out. A search result
  // cannot establish that a selected value disappeared from the whole
  // dataset: never silently broaden an empty search.
  const filterValue = useMemo(() => {
    if (!filterOptions || params.keywords) return requestedFilter
    const known = sanitizeFilterValueByCollections(
      requestedFilter,
      filterCollections,
    )
    return isSameFilterValue(requestedFilter, known) ? requestedFilter : known
  }, [filterOptions, filterCollections, params.keywords, requestedFilter])
  const filterCorrected = filterValue !== requestedFilter
  const page = filterCorrected ? 1 : params.page

  const documentFilter = useMemo((): DocumentFilter => {
    const type = listOf(filterValue.type)
    const run = listOf(filterValue.run)
    const statuses = run.filter((value) => value !== EMPTY_METADATA_FIELD)
    const fields = fieldsOf(filterValue.metadata)
    return {
      suffix: type.length > 0 ? type : undefined,
      run_status: statuses.length > 0 ? statuses : undefined,
      metadata: Object.keys(fields).length > 0 ? fields : undefined,
      return_empty_metadata: run.includes(EMPTY_METADATA_FIELD) || undefined,
    }
  }, [filterValue])

  const request = useMemo(
    () => ({
      knowledgeBaseId: kbId,
      page,
      page_size: params.pageSize,
      keywords: params.keywords,
      ...DOCUMENT_SORTS[params.sort],
      filter_params: documentFilter,
      enableSmartPolling: true,
      keepPrevious: true,
    }),
    [kbId, page, params, documentFilter],
  )
  const {
    documents,
    total,
    isLoading: isFirstLoad,
    isFetching,
    isError,
    isPrevious,
    refetch,
  } = useFetchDocumentList(request)

  // The last document of the last page is gone, or the address was too high.
  // There are documents, only no rows to keep: that is loading, not empty.
  const lastPage = Math.max(1, Math.ceil(total / params.pageSize))
  const withoutRows = documents.length === 0 && total > 0
  const pastTheEnd = withoutRows && !isPrevious && page > lastPage
  const isLoading = isFirstLoad || pastTheEnd || (withoutRows && isPrevious)
  useEffect(() => {
    if (filterCorrected)
      update(
        {
          type: listOf(filterValue.type),
          run: listOf(filterValue.run),
          metadata: fieldsOf(filterValue.metadata),
          page: 1,
        },
        true,
      )
    else if (pastTheEnd) update({ page: lastPage }, true)
  }, [filterCorrected, filterValue, pastTheEnd, lastPage, update])

  // The document list polls during parsing. Refresh the current facets only
  // when a running row leaves that state, including a filtered-out completion.
  const previousRunning = useRef<{
    request: typeof request
    ids: string[]
  }>(undefined)
  useEffect(() => {
    if (isLoading || isError || isPrevious) return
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
  }, [request, documents, isLoading, isError, isPrevious, refreshFilterOptions])

  const filterCount = useMemo(
    () =>
      [
        listOf(filterValue.type),
        listOf(filterValue.run),
        ...Object.values(fieldsOf(filterValue.metadata)),
      ].reduce((count, values) => count + values.length, 0),
    [filterValue],
  )

  // These rows answer an earlier question: still readable, never usable.
  const isStale = !isLoading && (isPrevious || typing)
  const filtered = filterCount > 0 || params.keywords !== ''
  const [settledFiltered, setSettledFiltered] = useState(filtered)
  if (!isStale && !isLoading && settledFiltered !== filtered)
    setSettledFiltered(filtered)

  const view = useMemo(
    () =>
      JSON.stringify([
        writeDocumentListParams(new URLSearchParams(), params).toString(),
        metadata,
      ]),
    [params, metadata],
  )
  const [selection, setSelection] = useState({ view, ids: NO_IDS })
  if (selection.view !== view) setSelection({ view, ids: NO_IDS })
  const selectedDocs = isStale ? NO_IDS : selection.ids
  const selectedDocuments = useMemo(
    () => documents.filter((doc) => selectedDocs.has(doc.id)),
    [documents, selectedDocs],
  )

  const changeSelection = useCallback(
    (change: (ids: Set<string>) => void) =>
      setSelection((current) => {
        const ids = new Set(current.ids)
        change(ids)
        return { ...current, ids }
      }),
    [],
  )
  const selectDoc = useCallback(
    (docId: string, checked: boolean) => {
      if (isStale) return
      changeSelection((ids) => {
        if (checked) ids.add(docId)
        else ids.delete(docId)
      })
    },
    [changeSelection, isStale],
  )
  const setSelectedDocs = useCallback(
    (docIds: string[]) => {
      if (isStale) return
      setSelection((current) => ({ ...current, ids: new Set(docIds) }))
    },
    [isStale],
  )
  const removeSelectedDocs = useCallback(
    (docIds: string[]) =>
      changeSelection((ids) => docIds.forEach((id) => ids.delete(id))),
    [changeSelection],
  )
  const clearSelection = useCallback(
    () => setSelection((current) => ({ ...current, ids: NO_IDS })),
    [],
  )

  const setSearchKeywords = useCallback(
    (text: string) => {
      setDraft((current) => ({ ...current, text }))
      clearSelection()
    },
    [clearSelection],
  )
  const setFilterValue = useCallback(
    (value: FilterValue) =>
      update({
        type: listOf(value.type),
        run: listOf(value.run),
        metadata: fieldsOf(value.metadata),
        page: 1,
      }),
    [update],
  )
  const clearAllFilters = useCallback(() => {
    setDraft((current) => ({ text: '', seen: current.seen }))
    update({ ...NO_FILTERS, keywords: '', page: 1 })
  }, [update])

  return {
    documents,
    total,
    isLoading,
    isFetching,
    isError,
    isStale,
    filterOptions,
    filterCollections,
    filterOptionsLoading,
    searchKeywords: draft.text,
    filterValue,
    sort: params.sort,
    selectedDocs,
    page,
    pageSize: params.pageSize,
    filterCount,
    settledFiltered,
    selectedDocuments,
    setSearchKeywords,
    setSearchComposing: setComposing,
    setFilterValue,
    setSort: (sort) => update({ sort, page: 1 }),
    setPage: (next) => update({ page: next }),
    setPageSize: (pageSize) => update({ pageSize, page: 1 }),
    selectDoc,
    setSelectedDocs,
    clearSelection,
    removeSelectedDocs,
    clearAllFilters,
    refreshFilterOptions,
    refetch,
  }
}
