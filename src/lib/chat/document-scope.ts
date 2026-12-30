import { createContext } from 'react'
import type { RetrievalDepth, ThinkingMode } from '@/api/conversation'

/** More than this is a dataset of its own, and would bury the draft. */
export const MAX_SCOPED_DOCUMENTS = 20

/**
 * The documents the next questions are limited to. Only ids are kept, here
 * and with a question: names come from `useScopedDocuments`.
 */
export interface DocumentScope {
  /** Where the app searches, and so where documents are chosen from. */
  datasetIds: readonly string[]
  docIds: readonly string[]
  setDocIds: (docIds: readonly string[]) => void
}

/** Null where a question cannot be limited: no app, or one without datasets. */
export const DocumentScopeContext = createContext<DocumentScope | null>(null)

/** What the reader chose for one question, besides its words. */
export interface TurnOptions {
  thinkingMode?: ThinkingMode
  retrievalDepth?: RetrievalDepth
  docIds?: readonly string[]
}

/** The documents of a stored question. An empty list limits nothing. */
export function readDocIds(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const ids = value.filter(
    (id): id is string => typeof id === 'string' && id.trim() !== '',
  )
  return ids.length ? ids : undefined
}

/** For a request message. The service refuses an empty list. */
export const docIdsPayload = (docIds?: readonly string[]) =>
  docIds?.length ? { doc_ids: [...docIds] } : {}
