import { useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { APIError, apiClient } from '@/api/client'
import { knowledgeAPI } from '@/api/knowledge'
import { knowledgeFiles, type LibraryFile } from '@/api/knowledge-files'
import { documentKeys } from '@/hooks/use-document-request'
import { knowledgeKeys } from '@/hooks/use-knowledge-request'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import type { KnowledgeBase } from '@/types/api'

export const libraryKeys = {
  all: ['knowledge-files'] as const,
  page: (parent: string | undefined, page: number) =>
    [...libraryKeys.all, parent, page] as const,
  listing: (parent: string | undefined, page: number, owner: string) =>
    [...libraryKeys.page(parent, page), owner] as const,
  names: (owner: string, ids: string[]) =>
    [...libraryKeys.all, 'names', owner, ids] as const,
  choices: (owner: string, keywords: string, page: number) =>
    [...libraryKeys.all, 'choices', owner, keywords, page] as const,
}

type Change = {
  file: LibraryFile
  add: KnowledgeBase[]
  remove: KnowledgeBase[]
}

export function useLinkTargets(
  owner: string,
  file: LibraryFile,
  keywords: string,
  page: number,
  editing: boolean,
) {
  const ids = [...new Set(file.kbs_info.map((link) => link.kb_id))].sort()
  const linked = useQuery({
    queryKey: libraryKeys.names(owner, ids),
    queryFn: ({ signal }) => knowledgeAPI.knowledgeBase.byIds(ids, signal),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
  const choices = useQuery({
    queryKey: libraryKeys.choices(owner, keywords, page),
    queryFn: ({ signal }) =>
      knowledgeAPI.knowledgeBase.list({
        keywords,
        page,
        page_size: 20,
        signal,
      }),
    enabled: editing,
    gcTime: 0,
    retry: false,
  })
  return { linked, choices }
}

function changed(): never {
  throw new APIError(409, 'LINK_CHANGED', 'File links have changed')
}

export function useKnowledgeFiles(
  dataset: string,
  parent: string | undefined,
  page: number,
  owner: string,
) {
  const client = useQueryClient()
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  const listing = useQuery({
    queryKey: libraryKeys.listing(parent, page, owner),
    queryFn: ({ signal }) => knowledgeFiles.list(parent, page, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const invalidate = async (ids: string[]) => {
    await Promise.all([
      client.invalidateQueries({ queryKey: knowledgeKeys.lists() }),
      ...ids.flatMap((id) => [
        client.invalidateQueries({ queryKey: documentKeys.datasetLists(id) }),
        client.invalidateQueries({ queryKey: knowledgeKeys.detail(id) }),
      ]),
    ])
  }
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: libraryKeys.all }),
      invalidate([dataset]),
    ])
  }
  const action = useMutation({
    mutationFn: (
      request: { ids: string[] } | { id: string; destination: string },
    ) =>
      'ids' in request
        ? knowledgeFiles.link({
            mode: 'add',
            fileIds: request.ids,
            datasetIds: [dataset],
          })
        : knowledgeFiles.move(request.id, request.destination),
    onSuccess: refresh,
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
  })

  const read = async (file: LibraryFile) => {
    const { data } = await listing.refetch({ throwOnError: true })
    const found = data?.entries.find((entry) => entry.id === file.id)
    if (
      !found ||
      file.name !== found.name ||
      file.parent_id !== found.parent_id ||
      found.type !== file.type
    )
      return changed()
    return found
  }
  const edit = useMutation({
    mutationFn: async ({ file, add, remove }: Change) => {
      const current = apiClient.captureOwner()
      const reviewed = [...add, ...remove]
      const [fresh, names] = await Promise.all([
        read(file),
        knowledgeAPI.knowledgeBase.byIds(reviewed.map((item) => item.id)),
      ])
      const mappings = (entry: LibraryFile, id: string) =>
        entry.kbs_info
          .filter((link) => link.kb_id === id)
          .map((link) => link.document_id)
          .sort()
      // The same dataset may now contain a different document. Never delete
      // that replacement on the basis of the previous confirmation.
      if (
        !active.current ||
        !current() ||
        reviewed.some(
          (item, i) =>
            names[i]?.id !== item.id ||
            names[i]?.name !== item.name ||
            names[i]?.tenant_id !== item.tenant_id ||
            names[i]?.nickname !== item.nickname ||
            JSON.stringify(mappings(file, item.id)) !==
              JSON.stringify(mappings(fresh, item.id)),
        )
      )
        return changed()
      await knowledgeFiles.link({
        mode: 'replace',
        fileId: file.id,
        datasetIds: add.map((item) => item.id),
        remove: remove.map((item) => item.id),
      })
      if (!current()) return changed()
      const actual = await read(file)
      if (
        !current() ||
        add.some((item) => !mappings(actual, item.id).length) ||
        remove.some((item) => mappings(actual, item.id).length)
      )
        return changed()
    },
    onSettled: async (_data, _err, { add, remove }) => {
      await invalidate([...add, ...remove].map((item) => item.id))
    },
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
  })
  return { listing, action, refresh, read, edit }
}
