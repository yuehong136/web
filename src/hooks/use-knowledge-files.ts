import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { knowledgeFiles } from '@/api/knowledge-files'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { documentKeys } from './use-document-request'

export const libraryKeys = {
  all: ['knowledge-files'] as const,
  page: (parent: string | undefined, page: number) =>
    [...libraryKeys.all, parent, page] as const,
}

export function useKnowledgeFiles(
  dataset: string,
  parent: string | undefined,
  page: number,
) {
  const client = useQueryClient()
  const listing = useQuery({
    queryKey: libraryKeys.page(parent, page),
    queryFn: ({ signal }) => knowledgeFiles.list(parent, page, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: libraryKeys.all }),
      client.invalidateQueries({
        queryKey: documentKeys.datasetLists(dataset),
      }),
    ])
  }
  const action = useMutation({
    mutationFn: (
      request: { ids: string[] } | { id: string; destination: string },
    ) =>
      'ids' in request
        ? knowledgeFiles.link(request.ids, dataset)
        : knowledgeFiles.move(request.id, request.destination),
    onSuccess: refresh,
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
  })
  return { listing, action, refresh }
}
