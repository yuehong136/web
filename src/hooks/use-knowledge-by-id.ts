import {
  useQueries,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
  type UseQueryResult,
} from '@tanstack/react-query'
import {
  knowledgeDetailQueryOptions,
  knowledgeKeys,
} from '@/hooks/use-knowledge-request'
import type { KnowledgeBase } from '@/types/api'

type KnowledgeListData = { kbs: KnowledgeBase[] }

/** The knowledge base as a list or picker already in the cache holds it. */
const findListedKnowledge = (client: QueryClient, id: string) => {
  for (const [, data] of client.getQueriesData<
    KnowledgeListData | InfiniteData<KnowledgeListData>
  >({ queryKey: knowledgeKeys.lists() })) {
    const pages = data ? ('pages' in data ? data.pages : [data]) : []
    for (const page of pages) {
      const listed = page.kbs?.find((kb) => kb.id === id)
      if (listed) return listed
    }
  }
  return undefined
}

const combineKnowledge = (results: UseQueryResult<KnowledgeBase>[]) => ({
  knowledgeBases: results.flatMap(({ data }) => (data ? [data] : [])),
  isLoading: results.some(({ isLoading }) => isLoading),
})

/**
 * The knowledge bases with these ids, for showing a saved choice by name.
 * There is no batch route, so each is read by id and shared through its
 * detail entry; one that a list has already loaded shows at once.
 */
export const useKnowledgeBasesById = (ids: readonly string[]) => {
  const queryClient = useQueryClient()
  return useQueries({
    queries: [...new Set(ids)].map((id) => ({
      ...knowledgeDetailQueryOptions(id),
      placeholderData: () => findListedKnowledge(queryClient, id),
    })),
    combine: combineKnowledge,
  })
}
