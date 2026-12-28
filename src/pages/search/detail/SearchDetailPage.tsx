import { useCallback, useEffect, useMemo, useState, type FC } from 'react'
import { usePageEntityTitle } from '@/components/layout/route-document'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams } from 'react-router'
import { APIError } from '@/api/client-types'
import { Button } from '@/components/ui/button'
import {
  PageLoadingState,
  PageEmptyState,
  PageErrorState,
} from '@/components/patterns/page-states'
import { ChatWorkspace } from '@/components/chat/chat-workspace'
import type { MessagePartsProps } from '@/components/chat/message-parts'
import {
  CitationMarks,
  useChatWorkspace,
} from '@/components/chat/chat-workspace-context'
import { useAuthStore } from '@/stores/auth'
import { useKnowledgeBasesById } from '@/hooks/use-knowledge-by-id'
import { useFetchSearchAppDetail } from '@/hooks/use-search-request'
import { useSearchStore } from '@/stores/search'
import { ROUTES } from '@/constants'
import {
  SearchExecutionMode,
  SearchSourceMode,
  type SearchApp,
} from '@/types/search'
import {
  stableSelector,
  useTranscript,
  useTranscriptIds,
} from '@/lib/chat/transcript-store'
import type { SearchShareDialog } from '../share/search-share-dialog'
import { prefersLessData, whenSettled } from '@/lib/idle'
import { isOutage } from '@/lib/is-outage'
import { formatDate } from '@/lib/utils'
import { toast } from '@/lib/toast'
import SearchDetailHeader from './components/search-detail-header'
import { SearchDraftComposer } from './components/search-draft-composer'
import SearchStarterView from './components/search-starter-view'
import { SearchTurnList } from './components/search-turns'
import {
  SearchSettingsDrawer,
  type UnreadSettings,
} from './components/search-settings-drawer'
import SearchMindmapDrawer from './mindmap/mindmap-drawer'
import { forgetSearchApp } from './hooks/search-session'
import {
  canExportSearchSession,
  sameMindmapSource,
  selectCanExport,
  selectMindmapSource,
} from './hooks/search-transcript'
import { useRoundChoices } from './hooks/use-round-choices'
import { useSessionScroll } from './hooks/use-session-scroll'
import { useSearchExecution } from './hooks/useSearchExecution'
import { useSearchSettings } from './hooks/useSearchSettings'

const loadExport = () => import('./export/search-session-export')
const prepareExport = () => void loadExport().catch(() => undefined)

export const SearchDetailPage: FC = () => {
  const { search } = useLocation()
  const { id } = useParams()
  const params = new URLSearchParams(search)
  const { t } = useTranslation()
  if (params.has('shared_id') || params.has('auth'))
    return (
      <PageErrorState
        title={t('searchPage.sharing.unavailable')}
        description={t('searchPage.sharing.requestNew')}
      />
    )
  return <PrivateSearchDetail key={id} />
}

function PrivateSearchDetail() {
  const user = useAuthStore((state) => state.user)
  const location = useLocation()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { searchApp, isCurrent, isLoading, isError, error, refetch } =
    useFetchSearchAppDetail()
  // Once read, the settings stay open for editing: a later request that fails
  // takes nothing away from them.
  const [isRead, setIsRead] = useState(false)
  if (isCurrent && !isRead) setIsRead(true)
  // A background fetch must not discard the draft on a temporary outage.
  // An inaccessible app must also release its evidence, even with cached data.
  const transient = isOutage(error)
  const unavailable = isError && (!searchApp || !transient)
  const { id: routeId } = useParams()
  const appId = searchApp?.id ?? routeId
  useEffect(() => {
    if (unavailable && !transient && appId) forgetSearchApp(appId)
  }, [unavailable, transient, appId])
  usePageEntityTitle(unavailable ? undefined : searchApp?.name)
  const identity = JSON.stringify([
    user?.id,
    user?.tenant_id,
    searchApp?.tenant_id,
    searchApp?.id,
    location.pathname,
  ])
  // Clearing releases the evidence dock as well as the answers. It keeps
  // unsent text, whereas navigating to another app starts with a new draft.
  const [session, setSession] = useState(0)
  const resetEvidence = useCallback(() => setSession((value) => value + 1), [])
  if (isLoading && !searchApp)
    return <PageLoadingState title={t('common.loading')} description={null} />
  if (unavailable)
    return (
      <PageErrorState
        title={t(
          error instanceof APIError && error.status === 403
            ? 'common.errors.forbidden'
            : 'searchPage.workspace.failed',
        )}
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
    // The list of passages below the answer goes by the numbers in it.
    <CitationMarks value="number">
      <ChatWorkspace scopeKey={`${identity}:${session}`}>
        <SearchSession
          key={identity}
          searchApp={searchApp}
          unreadSettings={
            isRead
              ? undefined
              : {
                  failed: isError && !isLoading,
                  onRetry: () => void refetch(),
                }
          }
          onClearEvidence={resetEvidence}
        />
      </ChatWorkspace>
    </CitationMarks>
  )
}

function SearchSession({
  searchApp,
  unreadSettings,
  onClearEvidence,
}: {
  searchApp: SearchApp
  unreadSettings?: UnreadSettings
  onClearEvidence: () => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const userId = useAuthStore((state) => state.user?.id)
  const canShare = Boolean(
    userId && userId === searchApp.tenant_id && userId === searchApp.created_by,
  )
  const [ShareDialog, setShareDialog] = useState<typeof SearchShareDialog>()
  const [loadingShare, setLoadingShare] = useState(false)
  const openShare = useCallback(
    async (trigger: HTMLButtonElement) => {
      // Pointer clicks do not focus buttons in WebKit. A slow import must
      // never steal focus from someone who has resumed writing their query.
      trigger.focus({ preventScroll: true })
      setLoadingShare(true)
      try {
        const dialog = await import('../share/search-share-dialog')
        if (trigger.isConnected && trigger === document.activeElement)
          setShareDialog(() => dialog.SearchShareDialog)
      } catch {
        if (trigger.isConnected) toast.error(t('common.failed'))
      } finally {
        setLoadingShare(false)
      }
    },
    [t],
  )
  const { settingsOpen, setSettingsOpen } = useSearchStore()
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
  const {
    session,
    transcript,
    phase,
    isSearching,
    search,
    stop,
    clear,
    retrieval,
  } = useSearchExecution(searchApp, appliedConfig)
  // The page follows the rounds' ids and a few facts that stay the same while
  // a summary streams; each round follows itself (`SearchTurnList`). A chunk
  // therefore renders its round, not this page.
  const turnIds = useTranscriptIds(transcript)
  const canExport = useTranscript(transcript, selectCanExport)
  const [mindmapSourceOf] = useState(() =>
    stableSelector(selectMindmapSource, sameMindmapSource),
  )
  const mindmapSource = useTranscript(transcript, mindmapSourceOf)

  const choices = useRoundChoices(session, turnIds)
  const scroller = useSessionScroll(session)
  const workspace = useChatWorkspace()!
  // Only the composer follows the text: a key press renders nothing else.
  const { draft } = session
  // Whoever writes a question is about to read its answer. On a slow
  // connection that can be long before the page has settled.
  useEffect(() => draft.subscribe(() => void SearchTurnList.preload()), [draft])
  useEffect(
    () =>
      prefersLessData()
        ? undefined
        : whenSettled(() => void SearchTurnList.preload()),
    [],
  )
  const [prefillVersion, setPrefillVersion] = useState(0)
  const [mindmapOpen, setMindmapOpen] = useState(false)
  const executionMode = SearchExecutionMode.DEEP_RESEARCH
  const sourceMode = SearchSourceMode.KNOWLEDGE_BASE

  // The saved scope and the one being edited in the settings.
  const { knowledgeBases } = useKnowledgeBasesById([
    ...appliedConfig.kb_ids,
    ...config.kb_ids,
  ])
  const names = useMemo(
    () => new Map(knowledgeBases.map((kb) => [kb.id, kb.name])),
    [knowledgeBases],
  )
  const kbCount = appliedConfig.kb_ids.length
  const hasTurns = turnIds.length > 0

  const handleSearch = useCallback(
    (query: string) => {
      if (isSearching) return false
      if (!kbCount) {
        toast.error(t('searchPage.feedback.knowledgeRequired'))
        return false
      }
      void search(query, {
        executionMode,
        sourceMode,
      })
      return true
    },
    [executionMode, isSearching, search, sourceMode, kbCount, t],
  )

  const handleClear = useCallback(() => {
    clear()
    setPrefillVersion((value) => value + 1)
    onClearEvidence()
  }, [clear, onClearEvidence])

  const handleViewReference = useCallback<MessagePartsProps['onViewReference']>(
    (chunk, references, options) =>
      workspace.viewReference(chunk, references, options?.messageId, options),
    [workspace],
  )

  // Suggestions and prior questions are editable. Never submit, interrupt
  // the current run, overwrite a draft, or insert hidden answer context.
  const handlePrefill = useCallback(
    (query: string) => {
      const text = draft.getState()
      if (text.trim() !== query.trim() && !text.endsWith(`\n${query}`)) {
        draft.setState(text.trim() ? `${text}\n${query}` : query, true)
      }
      setPrefillVersion((prev) => prev + 1)
    },
    [draft],
  )

  const handleBack = useCallback(() => navigate(ROUTES.SEARCH), [navigate])

  const handleToggleSettings = useCallback(() => {
    setSettingsOpen(!settingsOpen)
    if (!settingsOpen) {
      setMindmapOpen(false)
    }
  }, [setSettingsOpen, settingsOpen])

  const scope = useMemo(
    () => ({
      ids: appliedConfig.kb_ids,
      names,
      onSettings: handleToggleSettings,
    }),
    [appliedConfig.kb_ids, names, handleToggleSettings],
  )

  const exportAppName = searchApp?.name || basicInfo.name
  const handleExport = useCallback(async () => {
    // Read when asked for, so the page does not follow every round's text.
    const turns = transcript.getMessages()
    if (!canExportSearchSession(turns)) return

    const now = new Date()
    try {
      const { downloadSearchSessionMarkdown } = await loadExport()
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
          sources: t('searchPage.export.document.sources'),
          untitled: t('searchPage.workspace.mapUntitledDocument'),
        },
      })
      toast.success(t('searchPage.export.success'))
    } catch {
      toast.error(t('searchPage.export.failed'))
    }
  }, [exportAppName, t, transcript])

  const { refine } = retrieval
  const { setFilter } = choices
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
      setFilter(turnId, docIds)
      void refine(turnId, { docIds })
    },
    [refine, setFilter],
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

  return (
    <div className="flex h-full flex-col bg-surface">
      {ShareDialog && canShare && (
        <ShareDialog
          app={searchApp}
          onClose={() => setShareDialog(undefined)}
        />
      )}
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
        onShare={canShare ? openShare : undefined}
        loadingShare={loadingShare}
        onExport={handleExport}
        onExportIntent={prepareExport}
        onToggleSettings={handleToggleSettings}
      />

      <div className="flex min-h-0 flex-1 bg-surface">
        <div className="flex min-w-0 flex-1 flex-col">
          <div
            ref={scroller}
            className="relative min-h-0 flex-1 overflow-y-auto bg-surface px-space-base py-space-lg"
          >
            {!hasTurns ? (
              <SearchStarterView
                onSearch={handleSearch}
                onStop={stop}
                isSearching={isSearching}
                draft={draft}
                prefillVersion={prefillVersion}
                onPrefill={handlePrefill}
                scope={scope}
                unsaved={isDirty}
              />
            ) : (
              <div className="mx-auto max-w-4xl space-y-space-base pb-space-base">
                {turnIds.length > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-space-xs border-b border-line-subtle pb-space-sm">
                    <p className="text-xs text-fg-muted">
                      {t('searchPage.workspace.turnCount', {
                        count: turnIds.length,
                      })}
                    </p>
                    <div className="flex items-center gap-space-xs">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => choices.setAll(true)}
                        disabled={choices.allExpanded}
                        className="h-7 px-space-sm text-xs"
                      >
                        {t('searchPage.workspace.expandAll')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => choices.setAll(false)}
                        disabled={choices.allCollapsed}
                        className="h-7 px-space-sm text-xs"
                      >
                        {t('searchPage.workspace.collapseAll')}
                      </Button>
                    </div>
                  </div>
                )}

                <SearchTurnList
                  transcript={transcript}
                  expandedByTurnId={choices.expanded}
                  docFilterByTurnId={choices.filters}
                  resultSizes={retrieval.sizes}
                  refining={retrieval.pending}
                  refinementErrors={retrieval.errors}
                  sourceOptions={retrieval.sources}
                  views={session.views}
                  onToggleExpand={choices.toggle}
                  onDocFilterChange={handleDocFilterChange}
                  onResultSizeChange={handleResultSizeChange}
                  onRetryResults={handleRetryResults}
                  onPrefill={handlePrefill}
                  knowledgeNames={names}
                  onViewReference={handleViewReference}
                />
              </div>
            )}
          </div>

          {hasTurns ? (
            <footer className="shrink-0 bg-surface px-space-base py-space-sm">
              <div className="mx-auto max-w-4xl">
                <SearchDraftComposer
                  draft={draft}
                  scope={scope}
                  unsaved={isDirty}
                  prefillVersion={prefillVersion}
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
          fallbackChunks={mindmapSource.chunks}
        />

        <SearchSettingsDrawer
          unread={unreadSettings}
          knowledgeBases={knowledgeBases}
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
