/**
 * Chat Request Hooks
 *
 * 使用 TanStack Query 管理聊天相关的服务器状态
 */

import { useCallback, useMemo } from 'react'
import {
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query'
import {
  conversationAPI,
  toConversationSummary,
  type ConversationPage,
  type ConversationSession,
  type DialogConversationSummary,
} from '@/api/conversation'
import { useHomeStore } from '@/stores/home'

// Query Keys 统一管理
export const chatKeys = {
  all: ['chat'] as const,
  conversations: () => [...chatKeys.all, 'conversations'] as const,
  conversationList: (params: Record<string, any>) =>
    [...chatKeys.conversations(), 'list', params] as const,
  conversationsByDialog: (dialogId: string) =>
    [...chatKeys.conversations(), 'byDialog', dialogId] as const,
  /** Under the app's list, so refreshing the list refreshes this too. */
  conversationTitles: (dialogId: string) =>
    [...chatKeys.conversationsByDialog(dialogId), 'titles'] as const,
  conversationDetail: (id: string) =>
    [...chatKeys.conversations(), 'detail', id] as const,
  conversationSummary: (id: string) =>
    [...chatKeys.conversationDetail(id), 'summary'] as const,
  messages: (conversationId: string) =>
    [...chatKeys.all, 'messages', conversationId] as const,
  // ExplorePage 话题列表：与 conversationsByDialog 同 API、同形状，
  // 但每次打开话题页都刷新，刻意不共 key
  dialogConversations: (dialogId: string) =>
    ['dialogConversations', dialogId] as const,
}

export const LIST_FRESH_MS = 2 * 60 * 1000
export const LIST_KEPT_MS = 5 * 60 * 1000
export const NO_CONVERSATIONS: DialogConversationSummary[] = []

export type ConversationPages = InfiniteData<ConversationPage, number>

/**
 * Pages in one list. A conversation updated between two page requests moves
 * to the top and pushes the rest down, so a row can arrive twice.
 */
export const mergeConversations = (
  ...lists: (readonly DialogConversationSummary[])[]
): DialogConversationSummary[] => {
  const merged = new Map<string, DialogConversationSummary>()
  for (const conversation of lists.flat())
    if (!merged.has(conversation.id)) merged.set(conversation.id, conversation)
  return [...merged.values()]
}

/** What the end of a list that loads as it is scrolled needs to know. */
export interface ListPaging {
  hasMore: boolean
  loading: boolean
  failed: boolean
  onLoadMore: () => void
}

interface ConversationPagesOptions {
  enabled?: boolean
  staleTime?: number
  gcTime?: number
  refetchOnWindowFocus?: boolean
  retry?: number
}

/** An app's conversations, one page at a time, as one list. */
export function useConversationPages(
  queryKey: readonly unknown[],
  dialogId: string,
  options: ConversationPagesOptions,
) {
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) =>
      conversationAPI.getConversationPage(dialogId, {
        page: pageParam,
        signal,
      }),
    initialPageParam: 1,
    getNextPageParam: (last: ConversationPage, _pages, page: number) =>
      last.hasMore ? page + 1 : undefined,
    ...options,
  })
  const { data, isFetching, fetchNextPage } = query
  const loaded = useMemo(
    () =>
      data
        ? mergeConversations(...data.pages.map((page) => page.sessions))
        : NO_CONVERSATIONS,
    [data],
  )
  // A page asked for during a refresh would cancel the refresh and could be
  // cut from a list that has shifted. The list's end asks again afterwards.
  const onLoadMore = useCallback(() => {
    if (!isFetching) void fetchNextPage({ cancelRefetch: false })
  }, [fetchNextPage, isFetching])
  const hasMore = query.hasNextPage
  const loading = query.isFetchingNextPage
  const failed = query.isFetchNextPageError
  const paging = useMemo<ListPaging>(
    () => ({ hasMore, loading, failed, onLoadMore }),
    [failed, hasMore, loading, onLoadMore],
  )
  return {
    loaded,
    isLoaded: query.isSuccess,
    /** Nothing to show yet. Refreshes and later pages keep the list. */
    isLoading: query.isLoading,
    isError: query.isLoadingError,
    error: query.isLoadingError ? query.error : null,
    refetch: query.refetch,
    paging,
  }
}

/**
 * 根据 dialog_id 获取对话列表（用于首页应用历史），按页加载。
 *
 * The conversation open in Home belongs to the list even when its page has
 * not been loaded: it is read on its own, so the sidebar can mark it and the
 * header can name it. Lists sort by update time, which puts it in its group.
 */
export const useFetchConversationsByDialog = (dialogId?: string | null) => {
  const id = dialogId || ''
  const { loaded, isLoaded, ...list } = useConversationPages(
    chatKeys.conversationsByDialog(id),
    id,
    {
      enabled: !!id,
      staleTime: LIST_FRESH_MS,
      gcTime: LIST_KEPT_MS,
      refetchOnWindowFocus: false,
    },
  )
  const openId = useHomeStore((state) =>
    id && state.selectedApps[0]?.id === id
      ? state.selectedConversationId
      : null,
  )
  const outside =
    isLoaded && !!openId && !loaded.some((item) => item.id === openId)
  const { data: open } = useQuery({
    queryKey: chatKeys.conversationSummary(openId ?? ''),
    queryFn: async () =>
      toConversationSummary(
        await conversationAPI.getConversationDetail(id, openId ?? ''),
      ),
    enabled: outside,
    staleTime: LIST_FRESH_MS,
    refetchOnWindowFocus: false,
  })
  const conversations = useMemo(
    () => (outside && open?.id === openId ? [...loaded, open] : loaded),
    [loaded, open, openId, outside],
  )
  return { ...list, conversations }
}

/**
 * Shows a change the server has confirmed in an app's loaded lists at once.
 * The refresh that follows settles the order and where the pages end.
 */
export function changeConversationLists(
  client: QueryClient,
  dialogId: string,
  change:
    | { type: 'created'; session: ConversationSession }
    | { type: 'renamed'; id: string; name: string }
    | { type: 'removed'; id: string },
) {
  const apply = (
    sessions: DialogConversationSummary[],
    pageIndex: number,
  ): DialogConversationSummary[] => {
    if (change.type === 'removed')
      return sessions.filter(({ id }) => id !== change.id)
    if (change.type === 'renamed')
      return sessions.map((item) =>
        item.id === change.id ? { ...item, name: change.name } : item,
      )
    return pageIndex
      ? sessions
      : mergeConversations([toConversationSummary(change.session)], sessions)
  }
  for (const queryKey of [
    chatKeys.conversationsByDialog(dialogId),
    chatKeys.dialogConversations(dialogId),
  ]) {
    client.setQueryData<ConversationPages>(
      queryKey,
      (data) =>
        data && {
          ...data,
          pages: data.pages.map((page, index) => ({
            ...page,
            sessions: apply(page.sessions, index),
          })),
        },
    )
    void client.invalidateQueries({ queryKey })
  }
  if (change.type !== 'created')
    void client.invalidateQueries({
      queryKey: chatKeys.conversationSummary(change.id),
    })
}
