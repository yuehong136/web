import { memo, useCallback, useEffect, useRef } from 'react'
import {
  useTranscriptIds,
  useTranscriptMessage,
} from '@/lib/chat/transcript-store'
import type { ChunkResult, DocAgg } from '@/types/search'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import type { SearchTranscript } from '../hooks/search-transcript'
import SearchTurnItem, { type SearchTurnItemProps } from './search-turn-item'

export interface SearchTurnListProps {
  transcript: SearchTranscript
  /** What the reader opened or closed; a round without an entry is open when it is the latest. */
  expandedByTurnId: Readonly<Record<string, boolean>>
  /** null or no entry means all documents of the round. */
  docFilterByTurnId: Readonly<Record<string, string[] | null>>
  resultSizes: Readonly<Record<string, number>>
  refining: Readonly<Record<string, boolean>>
  refinementErrors: Readonly<Record<string, boolean>>
  sourceOptions: Readonly<Record<string, DocAgg[]>>
  onToggleExpand: (turnId: string) => void
  onDocFilterChange: (turnId: string, docIds: string[] | null) => void
  onResultSizeChange: (turnId: string, size: number) => void
  onRetryResults: (turnId: string) => void
  onAskRelated: (question: string) => void
  onViewChunkDetail: (chunk: ChunkResult, allChunks: ChunkResult[]) => void
  onViewSummaryReference: (
    chunk: ReferenceChunk,
    allChunks: ReferenceChunk[],
  ) => void
}

/**
 * The rounds of a search session, as Home's and Explore's threads are built:
 * the list follows the ids and every round its own entry in the store, with
 * props that stay the same while another round changes. A streamed chunk
 * renders the round being written and nothing else.
 */
export const SearchTurnList = memo(function SearchTurnList({
  transcript,
  expandedByTurnId,
  docFilterByTurnId,
  resultSizes,
  refining,
  refinementErrors,
  sourceOptions,
  onToggleExpand,
  onDocFilterChange,
  onResultSizeChange,
  onRetryResults,
  onAskRelated,
  onViewChunkDetail,
  onViewSummaryReference,
}: SearchTurnListProps) {
  const ids = useTranscriptIds(transcript)
  // The page's handlers are new whenever the page renders; rounds get ones
  // that never change and call the latest.
  const handlers = useRef({
    onToggleExpand,
    onDocFilterChange,
    onResultSizeChange,
    onRetryResults,
    onAskRelated,
    onViewChunkDetail,
    onViewSummaryReference,
  })
  useEffect(() => {
    handlers.current = {
      onToggleExpand,
      onDocFilterChange,
      onResultSizeChange,
      onRetryResults,
      onAskRelated,
      onViewChunkDetail,
      onViewSummaryReference,
    }
  })
  const toggleExpand = useCallback(
    (turnId: string) => handlers.current.onToggleExpand(turnId),
    [],
  )
  const changeDocFilter = useCallback(
    (turnId: string, docIds: string[] | null) =>
      handlers.current.onDocFilterChange(turnId, docIds),
    [],
  )
  const changeResultSize = useCallback(
    (turnId: string, size: number) =>
      handlers.current.onResultSizeChange(turnId, size),
    [],
  )
  const retryResults = useCallback(
    (turnId: string) => handlers.current.onRetryResults(turnId),
    [],
  )
  const askRelated = useCallback(
    (question: string) => handlers.current.onAskRelated(question),
    [],
  )
  const viewChunkDetail = useCallback(
    (chunk: ChunkResult, allChunks: ChunkResult[]) =>
      handlers.current.onViewChunkDetail(chunk, allChunks),
    [],
  )
  const viewSummaryReference = useCallback(
    (chunk: ReferenceChunk, allChunks: ReferenceChunk[]) =>
      handlers.current.onViewSummaryReference(chunk, allChunks),
    [],
  )
  const latest = ids.length - 1
  return ids.map((id, index) => (
    <SearchTurnRow
      key={id}
      id={id}
      transcript={transcript}
      index={index}
      isLatest={index === latest}
      expanded={expandedByTurnId[id] ?? index === latest}
      selectedDocIds={docFilterByTurnId[id] ?? null}
      resultSize={resultSizes[id]}
      isRefining={refining[id]}
      refinementError={refinementErrors[id]}
      sourceOptions={sourceOptions[id]}
      onToggleExpand={toggleExpand}
      onDocFilterChange={changeDocFilter}
      onResultSizeChange={changeResultSize}
      onRetryResults={retryResults}
      onAskRelated={askRelated}
      onViewChunkDetail={viewChunkDetail}
      onViewSummaryReference={viewSummaryReference}
    />
  ))
})

interface SearchTurnRowProps extends Omit<
  SearchTurnItemProps,
  'turn' | 'onToggleExpand' | 'onResultSizeChange' | 'onRetryResults'
> {
  transcript: SearchTranscript
  /** The round's id in the transcript. */
  id: string
  onToggleExpand: (turnId: string) => void
  onResultSizeChange: (turnId: string, size: number) => void
  onRetryResults: (turnId: string) => void
}

/** One round: it alone follows its entry in the store. */
const SearchTurnRow = memo(function SearchTurnRow({
  transcript,
  id,
  onToggleExpand,
  onResultSizeChange,
  onRetryResults,
  ...item
}: SearchTurnRowProps) {
  const turn = useTranscriptMessage(transcript, id)
  const toggleExpand = useCallback(
    () => onToggleExpand(id),
    [onToggleExpand, id],
  )
  const changeResultSize = useCallback(
    (size: number) => onResultSizeChange(id, size),
    [onResultSizeChange, id],
  )
  const retryResults = useCallback(
    () => onRetryResults(id),
    [onRetryResults, id],
  )
  if (!turn) return null
  return (
    <SearchTurnItem
      {...item}
      turn={turn}
      onToggleExpand={toggleExpand}
      onResultSizeChange={changeResultSize}
      onRetryResults={retryResults}
    />
  )
})
