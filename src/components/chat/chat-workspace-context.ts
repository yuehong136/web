import { createContext, useContext } from 'react'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import type { ArtifactRef } from '@/lib/ai-workspace/contracts'

/**
 * What opens beside the answer: the document at the cited passage, the passage
 * with its scores, or every retrieved chunk. A source that is no document
 * shows its passage instead of the original.
 */
export type EvidenceView = 'original' | 'sources' | 'chunks'

export interface EvidenceOptions {
  view?: EvidenceView
  /** Chunks the answer cites; the panel marks the rest as not cited. `null`
   * while that is not known yet: then nothing is said of any chunk. */
  cited?: ReferenceChunk[] | null
}

export interface ChatWorkspaceActions {
  clearMessage?: (messageId: string) => void
  selectedArtifact?: ArtifactRef
  viewArtifact: (artifact: ArtifactRef) => void
  viewReference: (
    chunk: ReferenceChunk,
    references: ReferenceChunk[],
    messageId?: string,
    options?: EvidenceOptions,
  ) => void
  /** A source is about to be opened: fetch what shows it. */
  prepareOriginal?: () => void
  /** The evidence behind a message changed: what is open in it stays open. */
  updateReferences?: (
    messageId: string,
    references: ReferenceChunk[],
    cited: ReferenceChunk[] | null,
  ) => void
}

export const ChatWorkspaceContext = createContext<ChatWorkspaceActions | null>(
  null,
)
export const useChatWorkspace = () => useContext(ChatWorkspaceContext)

// Isolate navigation updates from the transcript. Only the chips and source
// strip need the selection; chunk ids alone could match another answer.
export const ActiveCitationContext = createContext<ReferenceChunk | undefined>(
  undefined,
)
export const useActiveCitation = () => useContext(ActiveCitationContext)

/**
 * The Markdown source of a finished answer. `null` while the answer streams
 * and around quoted documents: only a finished answer gets data views,
 * alerts and task lists.
 */
export const FinalAnswer = createContext<string | null>(null)

/**
 * How an answer marks its citations: with the document and page they lead to,
 * or with numbers where there is no room for a name, or where a list beside
 * the answer goes by the same numbers.
 */
export const CitationMarks = createContext<'place' | 'number'>('place')

/** A reader owns its evidence pane inside the modal's focus boundary. */
export const ReaderReferenceContext = createContext<
  ((chunk: ReferenceChunk) => void) | null
>(null)
