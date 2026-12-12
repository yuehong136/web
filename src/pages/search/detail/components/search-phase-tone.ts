import type { StatusDotTone } from '@/components/studio/collection-identity'
import type { RunPhase } from '@/lib/streaming'
import { SearchExecutionPhase, type SearchTurn } from '@/types/search'

/**
 * Status dot tone per search phase. Running phases are the AI moment (tide
 * dot, shimmering label); a stopped round stays neutral, never "done".
 */
export const SEARCH_PHASE_TONE: Record<SearchExecutionPhase, StatusDotTone> = {
  [SearchExecutionPhase.IDLE]: 'neutral',
  [SearchExecutionPhase.RETRIEVING]: 'running',
  [SearchExecutionPhase.SUMMARIZING]: 'running',
  [SearchExecutionPhase.RELATED]: 'running',
  [SearchExecutionPhase.COMPLETE]: 'success',
  [SearchExecutionPhase.ERROR]: 'error',
  [SearchExecutionPhase.STOPPED]: 'neutral',
}

/** Related questions start only after the summary received its terminal
 * event. At that point citations are already usable. */
export function summaryPhase(turn: SearchTurn): RunPhase {
  if (turn.phase === SearchExecutionPhase.STOPPED) return 'locallyStopped'
  if (turn.phase === SearchExecutionPhase.ERROR) {
    return turn.errorMessageKey === 'chat.stream.interrupted'
      ? 'interrupted'
      : 'failed'
  }
  return turn.isStreaming && turn.phase !== SearchExecutionPhase.RELATED
    ? 'running'
    : 'completed'
}
