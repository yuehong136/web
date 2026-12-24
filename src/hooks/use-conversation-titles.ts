import {
  queryOptions,
  useQueries,
  type UseQueryResult,
} from '@tanstack/react-query'
import {
  conversationAPI,
  type DialogConversationSummary,
} from '@/api/conversation'
import {
  chatKeys,
  LIST_FRESH_MS,
  LIST_KEPT_MS,
  mergeConversations,
  NO_CONVERSATIONS,
} from '@/hooks/use-chat-request'

interface ConversationTitles {
  conversations: DialogConversationSummary[]
  /** False while later pages are still being read. */
  complete: boolean
}

/**
 * Every conversation of an app, for a search by title. The server cannot
 * search titles, so the pages are read one after another, and what has been
 * read is shown while the rest arrives. Only a search in progress asks for it.
 */
const conversationTitlesOptions = (dialogId: string) =>
  queryOptions({
    queryKey: chatKeys.conversationTitles(dialogId),
    queryFn: async ({
      client,
      queryKey,
      signal,
    }): Promise<ConversationTitles> => {
      const shown = client.getQueryData<ConversationTitles>(queryKey)
      let conversations: DialogConversationSummary[] = []
      for (let page = 1; ; page += 1) {
        const next = await conversationAPI.getConversationPage(dialogId, {
          page,
          pageSize: 100,
          signal,
        })
        signal.throwIfAborted()
        conversations = mergeConversations(conversations, next.sessions)
        if (!next.hasMore) return { conversations, complete: true }
        // A refresh of a full list replaces it once, when it is full again.
        if (!shown?.complete) {
          client.setQueryData<ConversationTitles>(queryKey, {
            conversations: mergeConversations(
              conversations,
              shown?.conversations ?? NO_CONVERSATIONS,
            ),
            complete: false,
          })
        }
      }
    },
    // A search closed halfway leaves part of the list, which is never fresh.
    staleTime: ({ state }) => (state.data?.complete ? LIST_FRESH_MS : 0),
    gcTime: LIST_KEPT_MS,
    refetchOnWindowFocus: false,
  })

const combineTitles = (results: UseQueryResult<ConversationTitles>[]) => ({
  /** One list for each app asked for, in the same order. */
  lists: results.map(({ data }) => data?.conversations ?? NO_CONVERSATIONS),
  isSearching: results.some(
    ({ data, isFetching }) => isFetching && !data?.complete,
  ),
  isError: results.some(
    ({ data, isError, isFetching }) =>
      isError && !isFetching && !data?.complete,
  ),
  retries: results.map(({ refetch }) => refetch),
})

/** Pass the apps to search, or none while there is nothing to search for. */
export const useConversationTitles = (dialogIds: readonly string[]) =>
  useQueries({
    queries: dialogIds.map(conversationTitlesOptions),
    combine: combineTitles,
  })
