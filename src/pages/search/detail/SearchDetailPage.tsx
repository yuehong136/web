import React, { useCallback, useMemo, useState } from 'react'
import { usePageEntityTitle } from '@/components/layout/route-document'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import {
  PageLoadingState,
  PageEmptyState,
  PageErrorState,
} from '@/components/patterns/page-states'
import { ChatWorkspace } from '@/components/chat/chat-workspace'
import { useChatWorkspace } from '@/components/chat/chat-workspace-context'
import { useAuthStore } from '@/stores/auth'
import { useFetchSearchAppDetail } from '@/hooks/use-search-request'
import { useSearchStore } from '@/stores/search'
import { ROUTES } from '@/constants'
import {
  SearchExecutionMode,
  SearchSourceMode,
  type ChunkResult,
} from '@/types/search'
import { useChatDraft } from '@/lib/chat/draft-store'
import {
  stableSelector,
  useTranscript,
  useTranscriptIds,
} from '@/lib/chat/transcript-store'
import { copyToClipboard, formatDate } from '@/lib/utils'
import { toast } from '@/lib/toast'
import SearchDetailHeader from './components/search-detail-header'
import { SearchDraftComposer } from './components/search-draft-composer'
import SearchStarterView from './components/search-starter-view'
import { SearchTurnList } from './components/search-turn-list'
import SearchSettingsSheet from './components/SearchSettingsSheet'
import SearchMindmapDrawer from './mindmap/mindmap-drawer'
import {
  sameMindmapSource,
  selectCanExport,
  selectMindmapSource,
} from './hooks/search-transcript'
import { useSearchExecution } from './hooks/useSearchExecution'
import { useSearchSettings } from './hooks/useSearchSettings'
import { toReferenceChunk } from './search-reference-chunk'
import {
  canExportSearchSession,
  downloadSearchSessionMarkdown,
} from './export/search-session-export'

export const SearchDetailPage: React.FC = () => {
  const user = useAuthStore((state) => state.user)
  const location = useLocation()
  return (
    <ChatWorkspace
      scopeKey={`${user?.id ?? ''}:${user?.tenant_id ?? ''}:${location.pathname}`}
    >
      <SearchDetailContent />
    </ChatWorkspace>
  )
}

const SearchDetailContent: React.FC = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { settingsOpen, setSettingsOpen } = useSearchStore()
  const { searchApp, isLoading, isError, refetch } = useFetchSearchAppDetail()
  usePageEntityTitle(searchApp?.name)
  const {
    basicInfo,
    config,
    appliedConfig,
    updateBasicInfo,
    updateConfig,
    saveConfig,
    isSaving,
    isDirty,
  } = useSearchSettings(searchApp)
  const { transcript, phase, isSearching, search, stop, clear, retrieval } =
    useSearchExecution(searchApp, appliedConfig)
  // The page follows the rounds' ids and a few facts that stay the same while
  // a summary streams; each round follows itself (`SearchTurnList`). A chunk
  // therefore renders its round, not this page.
  const turnIds = useTranscriptIds(transcript)
  const canExport = useTranscript(transcript, selectCanExport)
  const [mindmapSourceOf] = useState(() =>
    stableSelector(selectMindmapSource, sameMindmapSource),
  )
  const mindmapSource = useTranscript(transcript, mindmapSourceOf)

  const [docFilterByTurnId, setDocFilterByTurnId] = useState<
    Record<string, string[] | null>
  >({})
  const workspace = useChatWorkspace()!
  // Only the composer follows the text: a key press renders nothing else.
  const { draft, setText: setQueryDraft } = useChatDraft()
  const [prefillVersion, setPrefillVersion] = useState(0)
  const [expandedByTurnId, setExpandedByTurnId] = useState<
    Record<string, boolean>
  >({})
  const [mindmapOpen, setMindmapOpen] = useState(false)
  const executionMode = SearchExecutionMode.DEEP_RESEARCH
  const sourceMode = SearchSourceMode.KNOWLEDGE_BASE

  const kbCount = appliedConfig?.kb_ids?.length || 0
  const hasTurns = turnIds.length > 0

  const handleSearch = useCallback(
    (query: string) => {
      if (!searchApp || !kbCount) {
        toast.error(t('searchPage.feedback.knowledgeRequired'))
        return false
      }
      void search(query, {
        executionMode,
        sourceMode,
      })
      return true
    },
    [executionMode, search, sourceMode, searchApp, kbCount, t],
  )

  const handleClear = useCallback(() => {
    clear()
    setDocFilterByTurnId({})
  }, [clear])

  const handleOpenChunkDetail = useCallback(
    (chunk: ChunkResult, chunks: ChunkResult[]) => {
      const mappedChunk = toReferenceChunk(chunk)
      const mappedChunks = chunks.map(toReferenceChunk)
      workspace.viewReference(mappedChunk, mappedChunks)
    },
    [workspace],
  )

  const handlePrefillFromCard = useCallback(
    (query: string) => {
      setQueryDraft(query)
      setPrefillVersion((prev) => prev + 1)
    },
    [setQueryDraft],
  )

  const handleBack = useCallback(() => navigate(ROUTES.SEARCH), [navigate])

  const handleToggleSettings = useCallback(() => {
    setSettingsOpen(!settingsOpen)
    if (!settingsOpen) {
      setMindmapOpen(false)
    }
  }, [setSettingsOpen, settingsOpen])

  const handleShare = useCallback(async () => {
    try {
      await copyToClipboard(window.location.href)
      toast.success(t('searchPage.workspace.shared'))
    } catch {
      toast.error(t('searchPage.workspace.copyFailed'))
    }
  }, [t])

  const exportAppName = searchApp?.name || basicInfo.name
  const handleExport = useCallback(() => {
    // Read when asked for, so the page does not follow every round's text.
    const turns = transcript.getMessages()
    if (!canExportSearchSession(turns)) return

    const now = new Date()
    try {
      downloadSearchSessionMarkdown({
        appName: exportAppName,
        turns,
        now,
        copy: {
          exportedAt: t('searchPage.export.document.exportedAt', {
            date: formatDate(now),
          }),
          round: (index) => t('searchPage.export.document.round', { index }),
          question: t('searchPage.export.document.question'),
          answer: t('searchPage.export.document.answer'),
          relatedQuestions: t('searchPage.export.document.relatedQuestions'),
          noSummary: t('searchPage.export.document.noSummary'),
        },
      })
      toast.success(t('searchPage.export.success'))
    } catch {
      toast.error(t('searchPage.export.failed'))
    }
  }, [exportAppName, t, transcript])

  // The ids are the same array until a round is added or the rounds are
  // cleared, so this runs then and not for a chunk. A new round opens alone;
  // otherwise the reader's choices are kept.
  const [previousTurnIds, setPreviousTurnIds] = useState<
    readonly string[] | null
  >(null)
  if (previousTurnIds !== turnIds) {
    setPreviousTurnIds(turnIds)
    setExpandedByTurnId((prev) => {
      if (!turnIds.length) return {}

      const latestTurnId = turnIds[turnIds.length - 1]
      const isNewTurn = !Object.prototype.hasOwnProperty.call(
        prev,
        latestTurnId,
      )

      const next: Record<string, boolean> = {}
      if (isNewTurn) {
        turnIds.forEach((turnId, idx) => {
          next[turnId] = idx === turnIds.length - 1
        })
        return next
      }

      turnIds.forEach((turnId, idx) => {
        next[turnId] = prev[turnId] ?? idx === turnIds.length - 1
      })
      return next
    })
  }

  const handleToggleTurnExpand = useCallback((turnId: string) => {
    setExpandedByTurnId((prev) => ({ ...prev, [turnId]: !prev[turnId] }))
  }, [])

  const handleExpandAllTurns = useCallback(() => {
    setExpandedByTurnId(
      Object.fromEntries(turnIds.map((turnId) => [turnId, true])),
    )
  }, [turnIds])

  const handleCollapseAllTurns = useCallback(() => {
    setExpandedByTurnId(
      Object.fromEntries(turnIds.map((turnId) => [turnId, false])),
    )
  }, [turnIds])

  const allExpanded = useMemo(
    () =>
      turnIds.length > 0 && turnIds.every((turnId) => expandedByTurnId[turnId]),
    [expandedByTurnId, turnIds],
  )

  const allCollapsed = useMemo(
    () =>
      turnIds.length > 0 &&
      turnIds.every((turnId) => !expandedByTurnId[turnId]),
    [expandedByTurnId, turnIds],
  )

  const { refine } = retrieval
  const handleResultSizeChange = useCallback(
    (turnId: string, size: number) => void refine(turnId, { size }),
    [refine],
  )
  const handleRetryResults = useCallback(
    (turnId: string) => void refine(turnId, {}),
    [refine],
  )
  const handleDocFilterChange = useCallback(
    (turnId: string, docIds: string[] | null) => {
      setDocFilterByTurnId((prev) => ({ ...prev, [turnId]: docIds }))
      void refine(turnId, { docIds })
    },
    [refine],
  )

  const isShareMode = useMemo(
    () => new URLSearchParams(location.search).has('shared_id'),
    [location.search],
  )
  const canOpenMindmap = Boolean(
    hasTurns &&
    mindmapSource.enabled &&
    mindmapSource.question.trim() &&
    mindmapSource.kbIds.length > 0,
  )

  const handleToggleMindmap = useCallback(() => {
    if (!canOpenMindmap && !mindmapOpen) return
    const next = !mindmapOpen
    if (next) setSettingsOpen(false)
    setMindmapOpen(next)
  }, [canOpenMindmap, mindmapOpen, setSettingsOpen])

  if (!canOpenMindmap && mindmapOpen) setMindmapOpen(false)

  if (isLoading)
    return <PageLoadingState title={t('common.loading')} description={null} />
  if (isError)
    return (
      <PageErrorState
        title={t('searchPage.workspace.failed')}
        description={null}
        onRetry={() => void refetch()}
      />
    )
  if (!searchApp)
    return (
      <PageEmptyState
        title={t('searchPage.workspace.missing')}
        action={
          <Button variant="outline" onClick={() => navigate(ROUTES.SEARCH)}>
            {t('searchPage.workspace.back')}
          </Button>
        }
      />
    )

  return (
    <div className="flex h-full flex-col bg-surface">
      <SearchDetailHeader
        appName={searchApp.name}
        appId={searchApp.id}
        avatar={searchApp.avatar}
        description={searchApp.description}
        kbCount={kbCount}
        phase={phase}
        phaseLabel={t(`searchPage.workspace.phases.${phase}`)}
        hasTurns={hasTurns}
        canOpenMindmap={canOpenMindmap}
        mindmapOpen={mindmapOpen}
        settingsOpen={settingsOpen}
        canExport={canExport}
        exportLabel={t('searchPage.export.action')}
        exportDisabledReason={t('searchPage.export.streamingDisabled')}
        onBack={handleBack}
        onClear={handleClear}
        onToggleMindmap={handleToggleMindmap}
        onShare={handleShare}
        onExport={handleExport}
        onToggleSettings={handleToggleSettings}
      />

      <div className="flex min-h-0 flex-1 bg-surface">
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="relative min-h-0 flex-1 overflow-y-auto bg-surface px-space-base py-space-lg">
            {!hasTurns ? (
              <SearchStarterView
                onSearch={handleSearch}
                onStop={stop}
                isSearching={isSearching}
                draft={draft}
                prefillVersion={prefillVersion}
                onPrefill={handlePrefillFromCard}
              />
            ) : (
              <div className="mx-auto max-w-6xl space-y-space-base pb-space-base">
                <div className="flex flex-wrap items-center justify-between gap-space-sm rounded-radius-lg border border-line-subtle bg-sunken px-space-base py-space-xs">
                  <p className="text-xs text-fg-muted">
                    {t('searchPage.workspace.turnCount', {
                      count: turnIds.length,
                    })}
                  </p>
                  <div className="flex items-center gap-space-xs">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleExpandAllTurns}
                      disabled={allExpanded}
                      className="h-7 px-space-sm text-xs"
                    >
                      {t('searchPage.workspace.expandAll')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleCollapseAllTurns}
                      disabled={allCollapsed}
                      className="h-7 px-space-sm text-xs"
                    >
                      {t('searchPage.workspace.collapseAll')}
                    </Button>
                  </div>
                </div>

                <SearchTurnList
                  transcript={transcript}
                  expandedByTurnId={expandedByTurnId}
                  docFilterByTurnId={docFilterByTurnId}
                  resultSizes={retrieval.sizes}
                  refining={retrieval.pending}
                  refinementErrors={retrieval.errors}
                  sourceOptions={retrieval.sources}
                  onToggleExpand={handleToggleTurnExpand}
                  onDocFilterChange={handleDocFilterChange}
                  onResultSizeChange={handleResultSizeChange}
                  onRetryResults={handleRetryResults}
                  onAskRelated={handleSearch}
                  onViewChunkDetail={handleOpenChunkDetail}
                  onViewSummaryReference={workspace.viewReference}
                />
              </div>
            )}
          </main>

          {hasTurns ? (
            <footer className="shrink-0 bg-surface px-space-base py-space-sm">
              <div className="mx-auto max-w-5xl">
                <SearchDraftComposer
                  draft={draft}
                  onSearch={handleSearch}
                  onStop={stop}
                  isSearching={isSearching}
                />
              </div>
            </footer>
          ) : null}
        </div>

        <SearchMindmapDrawer
          open={mindmapOpen}
          onOpenChange={setMindmapOpen}
          question={mindmapSource.question}
          kbIds={mindmapSource.kbIds}
          searchId={searchApp.id}
          isShareMode={isShareMode}
          fallbackChunks={mindmapSource.chunks}
        />

        <SearchSettingsSheet
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          name={basicInfo.name}
          description={basicInfo.description}
          avatar={basicInfo.avatar || undefined}
          onBasicInfoChange={updateBasicInfo}
          config={config}
          onConfigChange={updateConfig}
          onSave={saveConfig}
          isSaving={isSaving}
          isDirty={isDirty}
        />
      </div>
    </div>
  )
}

export default SearchDetailPage
