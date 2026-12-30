import { datasetSelectionId } from '@/lib/knowledge/dataset-id'
import { useQuery } from '@tanstack/react-query'
import { knowledgeAPI } from '@/api/knowledge'
import { knowledgeKeys } from '@/hooks/use-knowledge-request'
import { useAuthStore } from '@/stores/auth'
import type { KnowledgeBase } from '@/types/api'

/** Resolve a saved selection without treating list projections as full detail records. */
export function useSelectedKnowledge(
  selected: readonly string[],
  known: ReadonlyMap<string, KnowledgeBase>,
) {
  const actor = useAuthStore((s) => s.user?.id)
  const tenant = useAuthStore((s) => s.tenant?.id)
  const ordered = selected.map(datasetSelectionId)
  const ids = [...new Set(ordered)].sort()
  const missing = ids.filter((id) => !known.has(id))
  const selection = useQuery({
    queryKey: [...knowledgeKeys.lists(), 'selection', tenant, actor, ids],
    queryFn: async ({ signal }) => {
      const rows = await knowledgeAPI.knowledgeBase.byIds(missing, signal)
      const found = new Map(rows.map((row) => [row.id, row]))
      return ids.map((id) => known.get(id) ?? found.get(id))
    },
    enabled: missing.length > 0,
    initialData:
      ids.length && !missing.length
        ? ids.map((id) => known.get(id))
        : undefined,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })
  const resolved = new Map(
    ids.map((id, i) => [
      id,
      selection.isError ? undefined : selection.data?.[i],
    ]),
  )
  const rows = ordered.map((id) => known.get(id) ?? resolved.get(id))
  return {
    selectedKbs: rows,
    isResolving: (index: number) => !rows[index] && selection.isFetching,
    selectionFailed: rows.some((row) => !row) && !selection.isFetching,
    retrySelection: () => void selection.refetch(),
  }
}
