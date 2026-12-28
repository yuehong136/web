import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  infiniteQueryOptions,
  keepPreviousData,
  useInfiniteQuery,
  useQueries,
  useQueryClient,
} from '@tanstack/react-query'
import { knowledgeAPI } from '@/api/knowledge'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { knowledgeKeys } from '@/hooks/use-knowledge-request'
import { DocumentParserType } from '@/types/document-parser'
import type { KnowledgeBase } from '@/types/api'

type LoadKnowledge = (
  search?: string,
  page?: number,
) => Promise<{ kbs: KnowledgeBase[]; total: number }>

interface KnowledgeSelectorOptions {
  selectedIds: string[]
  /** Knowledge bases the owner already holds, to name a choice at once. */
  initial: KnowledgeBase[]
  extra: KnowledgeBase[]
  open: boolean
  load?: LoadKnowledge
  /**
   * List only this parser's knowledge bases, any of which may be combined.
   * Otherwise only searchable datasets with a common model can be added.
   */
  parserId?: string
}

export function useKnowledgeSelector({
  selectedIds,
  initial,
  extra,
  open,
  load,
  parserId,
}: KnowledgeSelectorOptions) {
  const [searchValue, setSearchValue] = useState('')
  const typed = searchValue.trim()
  const keywords = useDebouncedValue(typed, 200)
  const queryClient = useQueryClient()
  const listOptions = infiniteQueryOptions({
    queryKey: [...knowledgeKeys.lists(), 'selector', keywords, parserId ?? ''],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      load
        ? load(keywords, pageParam)
        : knowledgeAPI.knowledgeBase.list({
            keywords,
            page: pageParam,
            page_size: 20,
            parser_id: parserId,
          }),
    getNextPageParam: (last, pages) =>
      last.kbs.length > 0 &&
      pages.reduce((count, page) => count + page.kbs.length, 0) < last.total
        ? pages.length + 1
        : undefined,
  })
  const query = useInfiniteQuery({
    ...listOptions,
    // The rows on screen stay until the next search has its own.
    placeholderData: keepPreviousData,
    enabled: open,
  })
  const known = useMemo(
    () =>
      new Map(
        [
          ...initial,
          ...extra,
          ...(query.data?.pages.flatMap((page) => page.kbs) ?? []),
        ].map((kb) => [kb.id, kb]),
      ),
    [initial, extra, query.data],
  )
  const details = useQueries({
    queries: selectedIds.map((id) => ({
      queryKey: knowledgeKeys.detail(id),
      queryFn: () => knowledgeAPI.knowledgeBase.get(id),
      enabled: !known.has(id),
      staleTime: 5 * 60 * 1000,
    })),
  })
  const selectedKbs = selectedIds.map(
    (id, index) => known.get(id) ?? details[index].data,
  )
  useEffect(() => {
    for (const id of selectedIds) {
      const kb = known.get(id)
      if (kb && queryClient.getQueryData(knowledgeKeys.detail(id)) !== kb) {
        queryClient.setQueryData(knowledgeKeys.detail(id), kb)
      }
    }
  }, [known, queryClient, selectedIds])
  // Unknown selected models fail closed until their detail is resolved.
  const unresolved = selectedKbs.some((kb) => !kb?.embd_id)
  const selectedModels = new Set(selectedKbs.map((kb) => kb?.embd_id))
  // A partial projection can omit the count. chunk_num defaults to zero
  // for display, so only the server's explicit count can rule out a dataset.
  const unavailable = (kb: KnowledgeBase) =>
    !parserId &&
    (kb.parser_id === DocumentParserType.Tag || kb.chunk_count === 0)
  const isDisabled = (kb: KnowledgeBase) =>
    !parserId &&
    !selectedIds.includes(kb.id) &&
    (unavailable(kb) ||
      (selectedIds.length > 0 &&
        (unresolved ||
          selectedModels.size !== 1 ||
          !selectedModels.has(kb.embd_id))))

  const { hasNextPage, isFetching, fetchNextPage } = query
  const isSearching =
    keywords !== typed || query.isLoading || query.isPlaceholderData
  const needle = typed.toLocaleLowerCase()
  const displayKbs = [
    ...new Map(
      (query.data?.pages.flatMap((page) => page.kbs) ?? initial)
        .filter((kb) => !parserId || kb.parser_id === parserId)
        // Until the server answers, keep only the rows it would also return:
        // Enter must never pick one that does not match what is typed.
        .filter(
          (kb) => !isSearching || kb.name.toLocaleLowerCase().includes(needle),
        )
        .map((kb) => [kb.id, kb]),
    ).values(),
  ]
  // A page of duplicates can finish without changing the rendered item
  // count. Recheck whether the menu fills after each accepted page.
  const pagesRead = query.data?.pages.length
  const loadMore = useCallback(() => {
    if (pagesRead && !isFetching) void fetchNextPage({ cancelRefetch: false })
  }, [fetchNextPage, isFetching, pagesRead])
  const loadMoreFailed = query.isFetchNextPageError
  // Keep unavailable rows visible while finding the first usable page.
  const skipping =
    open &&
    !isSearching &&
    displayKbs.every(unavailable) &&
    hasNextPage &&
    !loadMoreFailed
  useEffect(() => {
    if (skipping) loadMore()
  }, [loadMore, pagesRead, skipping])

  return {
    /** Reads the first page as the pointer or focus arrives, before opening. */
    prepare: () => {
      if (!open) void queryClient.prefetchInfiniteQuery(listOptions)
    },
    searchValue,
    setSearchValue,
    selectedKbs,
    /** Chosen ids whose name is still on its way. */
    isResolving: (index: number) =>
      !selectedKbs[index] && details[index].isLoading,
    isDisabled,
    isSearching: isSearching || skipping,
    displayKbs,
    isError: query.isLoadingError,
    retry: () => void query.refetch(),
    hasNextPage: hasNextPage && !isSearching,
    isLoadingMore: query.isFetchingNextPage,
    loadMoreFailed,
    loadMore,
  }
}
