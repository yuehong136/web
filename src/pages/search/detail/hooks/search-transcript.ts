import {
  createTranscriptStore,
  type TranscriptState,
  type TranscriptStore,
} from '@/lib/chat/transcript-store'
import {
  SearchExecutionPhase,
  type ChunkResult,
  type SearchTurn,
} from '@/types/search'

/**
 * The rounds of one search session. They live in the store the chat surfaces
 * use, not in the page's state: a round subscribes to itself and the page to
 * the ids, so a streamed chunk renders the round being written and nothing
 * else.
 */
export type SearchTranscript = TranscriptStore<SearchTurn>
export type SearchTranscriptState = TranscriptState<SearchTurn>

export const createSearchTranscript = (
  initial: SearchTurn[] = [],
): SearchTranscript => createTranscriptStore(initial)

/** Ends every round that is still running; the others keep their identity. */
export const stopStreamingTurns = (turns: SearchTurn[]): SearchTurn[] =>
  turns.map((turn) =>
    turn.isStreaming
      ? { ...turn, isStreaming: false, phase: SearchExecutionPhase.STOPPED }
      : turn,
  )

// What the page reads from the rounds. Each keeps its value while a chunk only
// grows a summary, so the page has nothing to render per chunk.

/** Kept here, not with the export, which loads when it is asked for. */
export const canExportSearchSession = (
  turns: readonly Pick<SearchTurn, 'isStreaming'>[],
): boolean => turns.length > 0 && turns.every((turn) => !turn.isStreaming)

export const selectCanExport = (state: SearchTranscriptState) =>
  canExportSearchSession(state.messages)

/** What the mind map is drawn from: the latest round's question and sources. */
export interface SearchMindmapSource {
  enabled: boolean
  question: string
  kbIds: string[]
  chunks: ChunkResult[]
}

const NO_KB_IDS: string[] = []
const NO_CHUNKS: ChunkResult[] = []

/** Builds a new object on every call: wrap it in `stableSelector`. */
export const selectMindmapSource = (
  state: SearchTranscriptState,
): SearchMindmapSource => {
  const latest = state.messages.at(-1)
  return {
    enabled: Boolean(latest?.mindmapEnabled),
    question: latest?.query ?? '',
    kbIds: latest?.kbIdsSnapshot ?? NO_KB_IDS,
    chunks: latest?.chunks ?? NO_CHUNKS,
  }
}

export const sameMindmapSource = (
  previous: SearchMindmapSource,
  next: SearchMindmapSource,
) =>
  previous.enabled === next.enabled &&
  previous.question === next.question &&
  previous.kbIds === next.kbIds &&
  previous.chunks === next.chunks
