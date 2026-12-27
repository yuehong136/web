import {
  memo,
  useCallback,
  useEffect,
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
  type DocAgg,
  type SearchTurn,
} from '@/types/search'
import { Button } from '@/components/ui/button'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { StatusDot } from '@/components/studio/collection-identity'
import { useChatWorkspace } from '@/components/chat/chat-workspace-context'
import type { MessagePartsProps } from '@/components/chat/message-parts'
import { cn } from '@/lib/utils'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import {
  withoutCitationMarkers,
  withoutPartialCitation,
} from '@/utils/reference-utils'
import { extractThinkContent } from '@/utils/think-utils'
import {
  collectEvidence,
  knownCitations,
  withEvidenceDocuments,
} from '../search-evidence'
import { toReferenceChunk } from '../search-reference-chunk'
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
  /** Opens a passage beside the round, cited in the answer or not. */
  onViewReference: MessagePartsProps['onViewReference']
  /** The tab each round was left on. */
  views?: Map<string, string>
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
  onViewReference,
  views,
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
  const turnId = turn.id
  const [view, setView] = useState(() => views?.get(turnId))
  // Reveal a submitted question once. Stream updates must not move a reader
  // who is checking an earlier passage.
  useLayoutEffect(() => {
    if (isLatest) heading.current?.scrollIntoView?.({ block: 'nearest' })
  }, [isLatest])

  const answerPhase = summaryPhase(turn)
  const hits = useMemo(() => turn.chunks.map(toReferenceChunk), [turn.chunks])
  // Sources come with the end of the answer. Until then there is nothing to
  // number, and no reason to read the text again for every chunk of it.
  const answer =
    answerPhase === 'completed' || turn.summaryReferences.length
      ? turn.summary
      : null
  const evidence = useMemo(
    () =>
      collectEvidence(
        turn.summaryEnabled && answer
          ? extractThinkContent(answer).mainContent.trim() || null
          : null,
        turn.summaryReferences,
        hits,
      ),
    [answer, hits, turn.summaryEnabled, turn.summaryReferences],
  )
  const { cited, settled } = evidence
  const found = evidence.references.length
  const passages = useMemo(
    () =>
      selectedDocIds !== null
        ? evidence.passages.filter(({ chunk }) =>
            selectedDocIds.includes(chunk.document_id ?? ''),
          )
        : evidence.passages,
    [evidence, selectedDocIds],
  )
  // The answer has a retrieval of its own, with passages this one may lack.
  const fromAnswer = useMemo(() => {
    const returned = new Set(hits.map(({ id }) => `${id}`))
    return passages.filter(({ chunk }) => !returned.has(`${chunk.id}`)).length
  }, [hits, passages])
  const documents = sourceOptions ?? turn.docAggs
  const docs = useMemo(
    () => withEvidenceDocuments(documents, evidence.references),
    [documents, evidence],
  )

  // What is open beside the rounds follows this list, so both always agree on
  // what is cited and how many passages there are.
  const updateReferences = useChatWorkspace()?.updateReferences
  const latestEvidence = useRef(evidence)
  useEffect(() => {
    latestEvidence.current = evidence
    updateReferences?.(turnId, evidence.references, knownCitations(evidence))
  }, [evidence, turnId, updateReferences])
  const viewSummaryReference = useCallback<
    MessagePartsProps['onViewReference']
  >(
    (chunk, _own, options) => {
      const current = latestEvidence.current
      onViewReference(chunk, current.references, {
        cited: knownCitations(current),
        ...options,
        messageId: turnId,
      })
    },
    [onViewReference, turnId],
  )
  const viewPassage = useCallback(
    (chunk: ReferenceChunk) => viewSummaryReference(chunk, []),
    [viewSummaryReference],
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
  // No round is stored, finished or not: say so while a part can be copied.
  const unfinished =
    recoverable && turn.summaryEnabled && Boolean(turn.summary.trim())
  const hasSummary =
    turn.summaryEnabled &&
    (turn.isStreaming || Boolean(turn.summary.trim() || turn.thinking))
  // A missing response is distinct from a retrieval that returned zero hits.
  const retrieved =
    sourceOptions !== undefined ||
    turn.chunks.length > 0 ||
    turn.phase === SearchExecutionPhase.COMPLETE
  const hasResults = retrieved && !refinementError
  const failed = refinementError || (!retrieved && recoverable && !isRefining)
  const passageCount =
    selectedDocIds === null ? found : `${passages.length}/${found}`

  const passageView = (
    <div className="@container">
      <div className="mb-space-sm flex flex-wrap items-center justify-between gap-space-xs">
        <output className="text-xs text-fg-muted">
          {isRefining || (!retrieved && turn.isStreaming)
            ? t('searchPage.workspace.phases.retrieving')
            : hasResults && selectedDocIds?.length !== 0
              ? cited.length
                ? t('chat.thread.retrievedCited', {
                    count: found,
                    cited: cited.length,
                  })
                : t('chat.thread.retrieved', { count: found })
              : null}
        </output>
        {onResultSizeChange && (
          <SearchResultSize
            size={resultSize}
            total={hasResults && !isRefining ? turn.total : undefined}
            fromAnswer={fromAnswer}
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
        {selectedDocIds?.length === 0 && !failed ? (
          <output className="py-space-lg text-center text-sm text-fg-muted">
            {t('searchPage.workspace.emptyFilter')}
          </output>
        ) : (
          <div className="min-w-0 space-y-space-sm">
            {failed && (
              <output
                className={cn(
                  'block text-sm',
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
            )}
            {/* What the answer cites can be read even without the search. */}
            {(!failed || passages.length > 0) && (
              <SearchChunkList
                passages={passages}
                settled={settled}
                isLoading={(isRefining || !retrieved) && !passages.length}
                onViewDetail={viewPassage}
              />
            )}
          </div>
        )}
      </div>
    </div>
  )

  return (
    <section
      data-message-id={turnId}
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
            {(turn.errorMessageKey || turn.errorMessage || unfinished) && (
              <output
                className={cn(
                  'block rounded-radius-md p-space-base text-sm text-fg',
                  turn.phase === SearchExecutionPhase.STOPPED
                    ? 'bg-sunken'
                    : 'bg-warning-soft',
                )}
              >
                {t(
                  turn.phase === SearchExecutionPhase.STOPPED
                    ? 'chat.stream.locallyStopped'
                    : (turn.errorMessageKey ?? 'searchPage.workspace.failed'),
                )}
                {unfinished && (
                  <span className="block">{t('chat.stream.pageOnly')}</span>
                )}
              </output>
            )}
            {hasSummary ? (
              <Tabs
                value={view ?? 'summary'}
                onValueChange={(next: string) => {
                  setView(next)
                  views?.set(turnId, next)
                }}
              >
                <TabsList aria-label={turn.query} className="w-full">
                  <TabsTrigger value="summary">
                    <Sparkles aria-hidden />
                    {t('searchPage.workspace.summary')}
                  </TabsTrigger>
                  <TabsTrigger value="passages">
                    <FileText aria-hidden />
                    {t('searchPage.workspace.results')}
                    {(hasResults || found > 0) && !isRefining && (
                      <span className="text-xs text-fg-muted tabular-nums">
                        {passageCount}
                      </span>
                    )}
                  </TabsTrigger>
                </TabsList>
                <TabsContent forceMount value="summary">
                  <SearchSummaryCard
                    messageId={turnId}
                    summary={turn.summary}
                    thinking={turn.thinking}
                    phase={answerPhase}
                    references={turn.summaryReferences}
                    found={found}
                    onViewDetail={viewSummaryReference}
                  />
                </TabsContent>
                <TabsContent value="passages" forceMount={view !== undefined}>
                  {passageView}
                </TabsContent>
              </Tabs>
            ) : (
              passageView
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
