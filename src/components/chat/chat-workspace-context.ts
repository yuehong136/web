import { createContext, useContext } from 'react'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import type { ArtifactRef } from '@/lib/ai-workspace/contracts'

/** Which evidence tab opens: the selected source, or every retrieved chunk. */
export type EvidenceView = 'sources' | 'chunks'

export interface EvidenceOptions {
  view?: EvidenceView
  /** Chunks the answer cites; the panel marks the rest as not cited. */
  cited?: ReferenceChunk[]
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

/** A reader owns its evidence pane inside the modal's focus boundary. */
export const ReaderReferenceContext = createContext<
  ((chunk: ReferenceChunk) => void) | null
>(null)
