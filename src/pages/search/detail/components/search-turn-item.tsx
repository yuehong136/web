import {
  memo,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Pencil,
  Sparkles,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  SearchExecutionPhase,
  type ChunkResult,
  type DocAgg,
  type SearchTurn,
} from '@/types/search'
import { Button } from '@/components/ui/button'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { StatusDot } from '@/components/studio/collection-identity'
import type { MessagePartsProps } from '@/components/chat/message-parts'
import { cn } from '@/lib/utils'
import {
  withoutCitationMarkers,
  withoutPartialCitation,
} from '@/utils/reference-utils'
import { extractThinkContent } from '@/utils/think-utils'
import SearchChunkList from './search-chunk-list'
import { SEARCH_PHASE_TONE, summaryPhase } from './search-phase-tone'
import SearchDocFilterRail from './search-doc-filter-rail'
import SearchRelatedQuestions from './search-related-questions'
import { SearchScope } from './search-scope'
import SearchSummaryCard from './search-summary-card'

const SearchResultSize = lazyPanel(async () => ({
  default: (await import('./search-result-size')).SearchResultSize,
}))

export interface SearchTurnItemProps {
  index: number
  isLatest: boolean
  expanded: boolean
  turn: SearchTurn
  knowledgeNames?: ReadonlyMap<string, string>
  selectedDocIds: string[] | null
  onToggleExpand: () => void
  onDocFilterChange: (turnId: string, docIds: string[] | null) => void
  onPrefill: (question: string) => void
  onViewChunkDetail: (chunk: ChunkResult, allChunks: ChunkResult[]) => void
  onViewSummaryReference: MessagePartsProps['onViewReference']
  resultSize?: number
  isRefining?: boolean
  refinementError?: boolean
  onResultSizeChange?: (size: number) => void
  onRetryResults?: () => void
  sourceOptions?: DocAgg[]
}

function SearchTurnItem({
  index,
  isLatest,
  expanded,
  turn,
  knowledgeNames,
  selectedDocIds,
  onToggleExpand,
  onDocFilterChange,
  onPrefill,
  onViewChunkDetail,
  onViewSummaryReference,
  resultSize = 10,
  isRefining = false,
  refinementError = false,
  onResultSizeChange,
  onRetryResults,
  sourceOptions,
}: SearchTurnItemProps) {
  const { t } = useTranslation()
  const bodyId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const [view, setView] = useState<string>()
  const turnId = turn.id
  // Reveal a submitted question once. Stream updates must not move a reader
  // who is checking an earlier passage.
  useLayoutEffect(() => {
    if (isLatest) heading.current?.scrollIntoView?.({ block: 'nearest' })
  }, [isLatest])

  const filteredChunks = useMemo(
    () =>
      selectedDocIds !== null
        ? turn.chunks.filter((chunk) => selectedDocIds.includes(chunk.doc_id))
        : turn.chunks,
    [selectedDocIds, turn.chunks],
  )
  const changeDocFilter = useCallback(
    (docIds: string[] | null) => onDocFilterChange(turnId, docIds),
    [onDocFilterChange, turnId],
  )
  const interrupted = turn.errorMessageKey === 'chat.stream.interrupted'
  const phaseKey = interrupted ? 'interrupted' : turn.phase
  const recoverable =
    turn.phase === SearchExecutionPhase.ERROR ||
    turn.phase === SearchExecutionPhase.STOPPED
  const hasSummary =
    turn.summaryEnabled &&
    (turn.isStreaming || Boolean(turn.summary.trim() || turn.thinking))
  // A missing response is distinct from a retrieval that returned zero hits.
  const retrieved =
    sourceOptions !== undefined ||
    turn.chunks.length > 0 ||
    turn.phase === SearchExecutionPhase.COMPLETE
  const hasResults = retrieved && !refinementError
  const docs = sourceOptions ?? turn.docAggs

  const passages = (
    <div className="@container">
      <div className="mb-space-sm flex flex-wrap items-center justify-between gap-space-xs">
        <output className="text-xs text-fg-muted">
          {isRefining || (!retrieved && turn.isStreaming)
            ? t('searchPage.workspace.phases.retrieving')
            : hasResults && selectedDocIds?.length !== 0
              ? t('searchPage.workspace.candidateMatches', {
                  count: turn.total,
                  documents: turn.docAggs.length,
                })
              : null}
        </output>
        {onResultSizeChange && (
          <SearchResultSize
            size={resultSize}
            onChange={onResultSizeChange}
            disabled={turn.isStreaming || selectedDocIds?.length === 0}
          />
        )}
      </div>
      <div
        className={cn(
          'grid min-w-0 grid-cols-1 items-start gap-space-base',
          docs.length > 0 && '@3xl:grid-cols-[16rem_minmax(0,1fr)]',
        )}
      >
        <SearchDocFilterRail
          disabled={turn.isStreaming}
          docAggs={docs}
          selectedDocIds={selectedDocIds}
          onSelectionChange={changeDocFilter}
          hasSummary={hasSummary}
        />
        {refinementError || (!retrieved && recoverable && !isRefining) ? (
          <output
            className={cn(
              'text-sm',
              refinementError ? 'text-danger-fg' : 'text-fg-muted',
            )}
          >
            {t(
              refinementError
                ? 'searchPage.workspace.failed'
                : 'searchPage.workspace.unconfirmed',
            )}{' '}
            {onRetryResults && (
              <Button variant="outline" size="sm" onClick={onRetryResults}>
                {t('common.retry')}
              </Button>
            )}
          </output>
        ) : selectedDocIds?.length === 0 ? (
          <output className="py-space-lg text-center text-sm text-fg-muted">
            {t('searchPage.workspace.emptyFilter')}
          </output>
        ) : (
          <SearchChunkList
            chunks={filteredChunks}
            isLoading={(isRefining || !retrieved) && !filteredChunks.length}
            onViewDetail={onViewChunkDetail}
          />
        )}
      </div>
    </div>
  )

  return (
    <section
      className="@container min-w-0 border-b border-line-subtle pb-space-lg last:border-0"
      aria-busy={turn.isStreaming || isRefining}
    >
      <div className="flex min-w-0 items-center gap-space-sm text-xs text-fg-muted">
        <span className="shrink-0">
          {t('searchPage.workspace.round', { index: index + 1 })}
        </span>
        {isLatest && (
          <span className="hidden shrink-0 font-medium text-accent-fg @sm:inline">
            {t('searchPage.workspace.current')}
          </span>
        )}
        <SearchScope ids={turn.kbIdsSnapshot} names={knowledgeNames} />
        <output className="ms-auto inline-flex max-w-[53%] shrink-0">
          <StatusDot
            className="[&>span:last-child]:whitespace-normal"
            tone={interrupted ? 'warning' : SEARCH_PHASE_TONE[turn.phase]}
            label={t(`searchPage.workspace.phases.${phaseKey}`)}
          />
        </output>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onToggleExpand}
          aria-expanded={expanded}
          aria-controls={bodyId}
          aria-label={t(
            expanded
              ? 'searchPage.workspace.collapseRound'
              : 'searchPage.workspace.expandRound',
          )}
        >
          {expanded ? (
            <ChevronDown aria-hidden />
          ) : (
            <ChevronRight aria-hidden />
          )}
        </Button>
      </div>
      <div className="mt-space-xs flex items-start justify-between gap-space-sm">
        <h3
          ref={heading}
          className={cn(
            'min-w-0 leading-snug font-semibold text-fg',
            expanded ? 'text-xl' : 'text-base',
          )}
        >
          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={expanded}
            aria-controls={bodyId}
            className="rounded-radius-sm text-left wrap-anywhere whitespace-pre-wrap outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus"
          >
            {turn.query}
          </button>
        </h3>
        <Button
          type="button"
          variant="ghost"
          size={recoverable ? 'sm' : 'icon-sm'}
          onClick={() => onPrefill(turn.query)}
          title={t(
            recoverable
              ? 'searchPage.workspace.revise'
              : 'searchPage.workspace.addToDraft',
          )}
          aria-label={t(
            recoverable
              ? 'searchPage.workspace.revise'
              : 'searchPage.workspace.addToDraft',
          )}
        >
          <Pencil aria-hidden />
          {recoverable && (
            <span className="hidden @sm:inline">
              {t('searchPage.workspace.revise')}
            </span>
          )}
        </Button>
      </div>
      {!expanded && (
        <p className="mt-space-xs line-clamp-2 text-sm leading-relaxed wrap-anywhere text-fg-muted">
          {withoutCitationMarkers(
            withoutPartialCitation(
              extractThinkContent(turn.summary).mainContent,
            ),
          )
            .replace(/##\d+\$\$/g, '')
            .trim() || t('searchPage.workspace.collapsed')}
        </p>
      )}
      <div
        id={bodyId}
        hidden={!expanded}
        className="mt-space-sm min-w-0 space-y-space-base"
      >
        {expanded && (
          <>
            {(turn.errorMessageKey || turn.errorMessage) && (
              <output className="block rounded-radius-md bg-warning-soft p-space-base text-sm text-fg">
                {turn.errorMessageKey
                  ? t(turn.errorMessageKey)
                  : t('searchPage.workspace.failed')}
              </output>
            )}
            {hasSummary ? (
              <Tabs value={view ?? 'summary'} onValueChange={setView}>
                <TabsList aria-label={turn.query} className="w-full">
                  <TabsTrigger value="summary">
                    <Sparkles aria-hidden />
                    {t('searchPage.workspace.summary')}
                  </TabsTrigger>
                  <TabsTrigger value="passages">
                    <FileText aria-hidden />
                    {t('searchPage.workspace.results')}
                    {hasResults && !isRefining && (
                      <span className="text-xs text-fg-muted tabular-nums">
                        {filteredChunks.length}
                      </span>
                    )}
                  </TabsTrigger>
                </TabsList>
                <TabsContent forceMount value="summary">
                  <SearchSummaryCard
                    messageId={turnId}
                    summary={turn.summary}
                    thinking={turn.thinking}
                    phase={summaryPhase(turn)}
                    references={turn.summaryReferences}
                    onViewDetail={onViewSummaryReference}
                  />
                </TabsContent>
                <TabsContent value="passages" forceMount={view !== undefined}>
                  {passages}
                </TabsContent>
              </Tabs>
            ) : (
              passages
            )}
            {turn.relatedEnabled && !turn.isStreaming && (
              <SearchRelatedQuestions
                questions={turn.relatedQuestions}
                onSelect={onPrefill}
              />
            )}
          </>
        )}
      </div>
    </section>
  )
}

export default memo(SearchTurnItem)
