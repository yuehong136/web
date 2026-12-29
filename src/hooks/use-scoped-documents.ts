import {
  keepPreviousData,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { knowledgeAPI } from '@/api/knowledge'
import { documentKeys } from '@/hooks/use-document-request'
import type { Document } from '@/types/api'

export interface ScopedDocument {
  id: string
  /** Missing while it is read, when that failed, or when it is gone. */
  name?: string
  /** No dataset of the app has it any more. */
  isGone?: boolean
}

/** Rows of one dataset in the picker; a longer list is narrowed by name. */
const PAGE_SIZE = 30
/** The service reads this many documents by id at once. */
const MAX_IDS = 100

const scopeKeys = {
  known: (id: string) => [...documentKeys.all, 'scoped', id] as const,
  list: (datasetIds: readonly string[], docIds: readonly string[]) =>
    [...documentKeys.all, 'scoped', datasetIds, docIds] as const,
  search: (datasetIds: readonly string[], keywords: string) =>
    [...documentKeys.all, 'scope-search', datasetIds, keywords] as const,
}

/** Whoever names a document spares the chip a request for it. */
export const rememberScopedDocument = (
  client: QueryClient,
  { id, name }: { id: string; name: string },
) => client.setQueryData<ScopedDocument>(scopeKeys.known(id), { id, name })

async function readScopedDocuments(
  client: QueryClient,
  datasetIds: readonly string[],
  docIds: readonly string[],
): Promise<ScopedDocument[]> {
  // An id does not say which dataset has it.
  const answers = await Promise.allSettled(
    datasetIds.map((datasetId) =>
      knowledgeAPI.document.listByIds(datasetId, docIds.slice(0, MAX_IDS)),
    ),
  )
  const names = new Map<string, string>()
  for (const answer of answers)
    if (answer.status === 'fulfilled')
      for (const { id, name } of answer.value) {
        names.set(id, name)
        rememberScopedDocument(client, { id, name })
      }
  const failed = answers.find((answer) => answer.status === 'rejected')
  if (failed && !names.size) throw failed.reason
  return docIds.map((id, index) => ({
    id,
    name: names.get(id),
    // One that could not be asked for is not known to be gone.
    isGone: !failed && !names.has(id) && index < MAX_IDS,
  }))
}

/** The documents a question is limited to, by name, in their own order. */
export function useScopedDocuments(
  datasetIds: readonly string[],
  docIds: readonly string[],
): ScopedDocument[] {
  const client = useQueryClient()
  const known = () =>
    docIds.map(
      (id): ScopedDocument =>
        client.getQueryData<ScopedDocument>(scopeKeys.known(id)) ?? { id },
    )
  const { data } = useQuery({
    queryKey: scopeKeys.list(datasetIds, docIds),
    queryFn: () => readScopedDocuments(client, datasetIds, docIds),
    enabled: datasetIds.length > 0 && docIds.length > 0,
    // Chosen a moment ago, they need no request.
    initialData: () => {
      const documents = known()
      return documents.every(({ name }) => name) ? documents : undefined
    },
    placeholderData: known,
    staleTime: 60 * 1000,
  })
  return data ?? known()
}

export interface DocumentSearchGroup {
  datasetId: string
  documents: Document[]
  total: number
}

/** Documents of these datasets, newest first, by part of their name. Whether
 * one can be searched shows in its chunks, not in how its last run ended. */
export const useDocumentSearch = (
  datasetIds: readonly string[],
  keywords: string,
) =>
  useQuery({
    queryKey: scopeKeys.search(datasetIds, keywords),
    queryFn: async () => {
      const answers = await Promise.allSettled(
        datasetIds.map((datasetId) =>
          knowledgeAPI.document.list({
            kb_id: datasetId,
            keywords,
            page: 1,
            page_size: PAGE_SIZE,
            filter_params: {},
          }),
        ),
      )
      const groups: DocumentSearchGroup[] = []
      let unread = 0
      let reason: unknown
      answers.forEach((answer, index) => {
        if (answer.status === 'fulfilled')
          groups.push({
            datasetId: datasetIds[index],
            documents: answer.value.docs,
            total: answer.value.total,
          })
        else {
          unread += 1
          reason = answer.reason
        }
      })
      // A dataset out of reach leaves the others to choose from.
      if (!groups.length && unread) throw reason
      return { groups, unread }
    },
    enabled: datasetIds.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  })
