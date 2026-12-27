import { useExploreConversation } from '@/pages/explore/hooks/use-explore-conversation'
import { useExploreConversationChanges } from '@/pages/explore/hooks/use-explore-conversation-changes'
import { useExploreSend } from '@/pages/explore/hooks/use-explore-send'
import { useExploreAskAgain } from '@/pages/explore/hooks/use-explore-ask-again'
import { useExploreQueue } from '@/pages/explore/hooks/use-explore-queue'
import { useCallback, useMemo, useRef, useState, type FC } from 'react'
import {
  CompareModelsButton,
  ExploreModelComparison,
} from '@/pages/explore/components/explore-model-comparison'
import { RotateCw } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import type { RetrievalDepth } from '@/api/conversation'
import { hasKnowledgeSearch, requestedDepth } from '@/lib/chat/retrieval-depth'
import { withQuote } from '@/lib/chat/quoted-question'
import { useTranscript } from '@/lib/chat/transcript-store'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import { toast } from '@/lib/toast'
import { uploadConfig } from '@/config/chat'
import { ROUTES } from '@/constants'
import { findFirstEnabledModelByType } from '@/stores/model'
import { useModelSelectorRequest } from '@/hooks/use-model-selector-request'
import { ModelOwner } from '@/hooks/model-owner'
import { useConversationAddress } from '@/lib/conversation-address'
import { PageLoadingState } from '@/components/patterns/page-states'
import { useExploreScope } from './hooks/use-explore-scope'
import { useKnowledgeBases, useRerankModels } from '@/hooks/use-chat-settings'
import { useChatUpload } from '@/hooks/use-chat-upload'
import { useDialogConversations } from './hooks/use-dialog-conversations'
import { useExploreAddress } from './hooks/use-explore-address'
import { useExploreCloseGuard } from './hooks/use-explore-close-guard'
import { useExploreDraft } from './hooks/use-explore-draft'
import { useExploreDrop } from './hooks/use-explore-drop'
import { useExploreSettings } from './hooks/use-explore-settings'
import { useFocusAfterFailure } from './hooks/use-focus-after-failure'
import { useTranslation } from 'react-i18next'
import { ChatSettingsPanel } from '@/components/chat/ChatSettingsPanel'
import { SessionTurnContext } from '@/components/chat/session-turn-actions'
import { applyTurnChange } from '@/lib/chat/session-turn'
import { useSubmitGate } from '@/hooks/use-submit-gate'
import { ChatWorkspace } from '@/components/chat/chat-workspace'
import type { ChatComposerRef } from '@/components/chat/chat-composer'
import { ComposerEntrance } from '@/components/chat/composer-entrance'
import {
  readComposerOrigin,
  type ComposerOrigin,
} from '@/components/chat/composer-origin'
import { MessageQueue } from '@/components/chat/message-queue'
import {
  ConversationSkeleton,
  ConversationUnavailable,
  NothingSavedYet,
} from '@/components/patterns/chat/conversation-states'
import { ExploreSidebar, type ExploreTab } from './components/explore-sidebar'
import {
  ExploreAppModel,
  ExploreDraftComposer,
} from './components/explore-composer'
import { ExploreDropOverlay } from './components/explore-drop-overlay'
import { ExploreEmpty } from './components/explore-empty'
import { ExploreHeader } from './components/explore-header'
import { ExploreMarket } from './components/explore-market'
import { ExploreSettingsButton } from './components/explore-settings-button'
import { ExploreThread } from './components/explore-thread'

/** The address names the app; without one it is the first in the workspace. */
export const ExplorePage: FC = () => {
  const scope = useExploreScope()
  return (
    <ModelOwner.Provider value={scope.owner}>
      <ExploreWorkspace key={scope.workspace} scope={scope} />
    </ModelOwner.Provider>
  )
}

function ExploreWorkspace({
  scope,
}: {
  scope: ReturnType<typeof useExploreScope>
}) {
  const {
    apps,
    app: currentApp,
    selectedApp,
    isMarket,
    appFailure,
    readApp,
    comparing,
    setComparing,
    settingsPanelOpen,
    setSettingsPanelOpen,
  } = scope
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { myLLMs, modelRequest, isPending } = useModelSelectorRequest()

  const {
    data: dialogApps = [],
    isLoading: dialogAppsLoading,
    error: dialogAppsError,
  } = apps

  // 状态管理
  const { conversationId } = useConversationAddress(ROUTES.EXPLORE)
  const [activeTab, setActiveTab] = useState<ExploreTab>(
    conversationId ? 'topics' : 'workspace',
  )
  const mode = isMarket ? 'market' : 'chat'
  const conversation = useExploreConversation()
  const {
    transcript,
    selectedConversationDetail,
    activeConversationKey,
    isStreaming,
    isLoadingConversation,
    fetchConversationDetail,
    abortChat,
  } = conversation
  // Not a new chat while it loads, nor when it cannot be read.
  const failure = appFailure ?? conversation.failure
  const isOpening =
    !failure &&
    (conversationId
      ? selectedConversationDetail?.id !== conversationId
      : scope.pending || (!!selectedApp && !currentApp))
  // The page follows only whether there is a thread; its rows follow the rest.
  const isEmptyThread = useTranscript(
    transcript,
    (state) => state.ids.length === 0,
  )
  const hasQuestion = useTranscript(transcript, (state) =>
    state.messages.some(({ role }) => role === 'user'),
  )
  useExploreCloseGuard(conversation)
  const drafting = useExploreDraft()
  const { draft, setText: setInputValue, quote, setQuote } = drafting
  const [selectedModel, setSelectedModel] = useState<string | null>(null)
  const settingsButton = useRef<HTMLButtonElement>(null)
  const closeSettings = () => {
    setSettingsPanelOpen(false)
    settingsButton.current?.focus()
  }

  // 附件面板；拖入文件时自动打开，松手即上传
  const [headerOpen, setHeaderOpen] = useState(false)
  const [depth, chooseDepth] = useState<RetrievalDepth | null>()
  const [enableInternet, setEnableInternet] = useState(false)

  // 获取选中应用的详情和设置
  const appSettings = useExploreSettings(currentApp ? selectedApp : '')
  const canSearch = hasKnowledgeSearch(currentApp, appSettings.saved)
  const retrievalDepth = requestedDepth(canSearch, appSettings.reasoning, depth)
  const internetAvailable = Boolean(appSettings.saved.tavilyApiKey?.trim())

  const {
    files: uploadFiles,
    uploading: isUploading,
    upload: uploadFile,
    removeFile: removeUploadFile,
    clearFiles: clearUploadFiles,
    getUploadedFiles,
    hasError: hasUploadError,
    retry: retryUploadFile,
  } = useChatUpload()
  const addFile = useCallback(
    (file: File) => {
      if (file.size > uploadConfig.maxSize) {
        toast.error(t('explore.toast.fileTooLarge', { name: file.name }))
        return
      }
      void uploadFile(file).then((result) => {
        if (result)
          toast.success(t('explore.toast.uploadSuccess', { name: file.name }))
      })
    },
    [t, uploadFile],
  )
  const { containerRef: dropContainerRef, isDragging } = useExploreDrop(
    () => setHeaderOpen(true),
    (files) => Array.from(files).forEach(addFile),
  )

  // Files, the quote and the depth are for one question in one conversation.
  const clearAdditions = useCallback(() => {
    clearUploadFiles()
    setQuote('')
    chooseDepth(undefined)
  }, [clearUploadFiles, setQuote])
  const openConversation = useExploreAddress({
    conversation,
    selectedApp,
    pending: scope.pending,
    onLeave: clearAdditions,
  })

  const { knowledgeBases, loadKnowledgeBases } = useKnowledgeBases()
  const rerankModels = useRerankModels(myLLMs)

  const {
    conversations: dialogConversations,
    isLoading: dialogConversationsLoading,
    error: dialogConversationsError,
    refetch: refetchConversations,
    paging: dialogConversationsPaging,
  } = useDialogConversations(
    selectedApp,
    !!selectedApp && activeTab === 'topics',
    selectedConversationDetail,
  )
  const uploadedAttachments = useMemo(
    () => getUploadedFiles(),
    [getUploadedFiles],
  )
  const hasUploadingFiles =
    isUploading || uploadFiles.some((file) => file.status === 'uploading')
  const { isPending: editing, run: runEdit } = useSubmitGate()
  // A failed file is retried or removed first: the question would go without it.
  const canSend =
    !editing &&
    !isStreaming &&
    !isLoadingConversation &&
    !isOpening &&
    // The app of the address may still be on its way.
    (!selectedApp || !!currentApp) &&
    !hasUploadingFiles &&
    !hasUploadError

  if (
    !selectedApp &&
    !modelRequest.error &&
    !modelRequest.loading &&
    myLLMs &&
    !selectedModel
  ) {
    const firstModel = findFirstEnabledModelByType(myLLMs, 'chat')
    if (firstModel) setSelectedModel(firstModel)
  }

  const send = useExploreSend({
    conversation,
    selectedApp,
    appModelReference: appSettings.saved.llmId,
    selectedModel,
    settings: appSettings.saved,
    retrievalDepth,
    enableInternet: enableInternet && internetAvailable,
    uploadedAttachments,
    clearUploadFiles: clearAdditions,
    setInputValue,
    refetchConversations,
  })

  const composerInput = useRef<ChatComposerRef>(null)
  const focusComposer = useCallback(() => composerInput.current?.focus(), [])
  useFocusAfterFailure(composerInput, failure, isOpening)
  const askAbout = useCallback(
    (text: string) => {
      setQuote(text)
      focusComposer()
    },
    [setQuote, focusComposer],
  )
  const thread = useRef<HTMLDivElement>(null)
  const askAgain = useExploreAskAgain({
    conversation,
    send,
    blocked: isStreaming || editing,
    threadRoot: thread,
    onAsked: focusComposer,
  })
  // After the hook above: turns that come back are shown before the next
  // queued question is added to them.
  const queue = useExploreQueue({
    conversation,
    send,
    draft: drafting,
    blocked: editing,
  })
  const editQueued = (id: string) => {
    chooseDepth(
      queue.items.find((item) => item.id === id)?.retrievalDepth ?? null,
    )
    queue.editInDraft(id)
    // After the draft has been drawn, at its end.
    requestAnimationFrame(() => {
      const input = composerInput.current?.inputElement
      focusComposer()
      input?.setSelectionRange(input.value.length, input.value.length)
    })
  }

  // 首条消息从空白页发出时记下输入框位置，对话里的输入框从这里滑到底部
  const emptyComposer = useRef<HTMLDivElement>(null)
  const [dockFrom, setDockFrom] = useState<ComposerOrigin | null>(null)
  const handleSubmit = (message: string) => {
    const origin = isEmptyThread
      ? readComposerOrigin(emptyComposer.current)
      : null
    // Files can go without a text, but a quote needs a question to go with.
    const sending = send(
      quote
        ? withQuote(quote, message.trim() || t('explore.attachmentOnlyPrompt'))
        : message,
    )
    if (sending === false) return
    if (!origin) return
    setDockFrom(origin)
    // Read once, by the composer this message docks; not by a later one.
    void sending.finally(() =>
      setDockFrom((current) => (current === origin ? null : current)),
    )
  }

  const handleCopyContent = useCallback(
    (content: string) =>
      void copyToClipboardWithFeedback(
        content,
        t('explore.toast.copied'),
        t('explore.toast.copyFailed'),
      ),
    [t],
  )

  const changes = useExploreConversationChanges({
    conversation,
    conversations: dialogConversations,
    selectedApp,
    conversationId: conversationId ?? activeConversationKey,
    openConversation,
  })

  if (comparing && appFailure !== 'missing') {
    // Comparison columns are seeded once, from the new app's own inventory.
    if ((isPending && scope.owner !== null) || appSettings.loading)
      return <PageLoadingState />
    return (
      <ExploreModelComparison
        appId={selectedApp}
        appName={currentApp?.name || t('explore.assistantFallback')}
        providers={myLLMs ?? {}}
        modelRequest={modelRequest}
        settings={appSettings.saved}
        initialModel={appSettings.saved.llmId || selectedModel || undefined}
        canSearch={canSearch}
        defaultDepth={requestedDepth(canSearch, appSettings.reasoning)}
        internetAvailable={internetAvailable}
        onClose={() => {
          setComparing(false)
          requestAnimationFrame(focusComposer)
        }}
      />
    )
  }
  // No answer has been completed in it, or none that the service has yet.
  const isUnsaved =
    !!conversationId && !isOpening && !hasQuestion && !changes.isBlank
  const note = isUnsaved && (
    <NothingSavedYet
      onRefresh={() =>
        void fetchConversationDetail(selectedApp, conversationId)
      }
    />
  )
  const composer = (
    <ExploreDraftComposer
      inputRef={composerInput}
      placement={isEmptyThread ? 'empty' : 'thread'}
      draft={draft}
      canSend={canSend}
      quote={quote}
      onQuoteRemove={() => setQuote('')}
      onSubmit={handleSubmit}
      onStop={abortChat}
      onQueue={(message) => {
        queue.addDraft(message, retrievalDepth)
        chooseDepth(undefined)
      }}
      isStreaming={isStreaming}
      disabled={isLoadingConversation || editing}
      uploads={{
        files: uploadFiles,
        uploading: hasUploadingFiles,
        readyCount: uploadedAttachments.length,
        hasError: hasUploadError,
        add: addFile,
        remove: removeUploadFile,
        retry: (uid) => void retryUploadFile(uid),
      }}
      attachmentsOpen={headerOpen}
      onAttachmentsOpenChange={setHeaderOpen}
      dragging={isDragging}
      retrievalDepth={retrievalDepth}
      onRetrievalDepthChange={
        canSearch ? (value) => chooseDepth(value ?? null) : undefined
      }
      internet={enableInternet}
      onInternetChange={setEnableInternet}
      internetAvailable={internetAvailable}
      model={
        appSettings.saved.llmId ? (
          <ExploreAppModel reference={appSettings.saved.llmId} />
        ) : undefined
      }
    />
  )

  return (
    <ChatWorkspace
      scopeKey={`${selectedApp}:${activeConversationKey ?? 'draft'}`}
    >
      <div ref={dropContainerRef} className="flex h-full min-h-0 bg-surface">
        {isDragging && <ExploreDropOverlay />}

        <ExploreSidebar
          activeTab={activeTab}
          mode={mode}
          selectedApp={appFailure ? '' : selectedApp}
          app={currentApp}
          dialogApps={dialogApps}
          dialogAppsLoading={dialogAppsLoading}
          dialogAppsError={dialogAppsError}
          dialogConversations={changes.conversations}
          dialogConversationsLoading={dialogConversationsLoading}
          dialogConversationsError={dialogConversationsError}
          dialogConversationsPaging={dialogConversationsPaging}
          activeConversationKey={conversationId ?? activeConversationKey}
          failedConversationNames={changes.failedNames}
          t={t}
          onTabChange={setActiveTab}
          onCreateConversation={changes.create}
          onRenameConversation={changes.rename}
          onDiscardConversationName={changes.discardRename}
          onDeleteConversation={changes.remove}
        />

        <div className="flex min-w-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            <ExploreHeader
              mode={mode}
              app={currentApp}
              title={changes.title}
              isOpening={isOpening}
              actions={
                !appFailure && (
                  <>
                    <CompareModelsButton
                      onClick={() => setComparing(true)}
                      disabled={
                        !canSend || modelRequest.loading || appSettings.loading
                      }
                    />
                    <ExploreSettingsButton
                      ref={settingsButton}
                      open={settingsPanelOpen}
                      onToggle={() => setSettingsPanelOpen(!settingsPanelOpen)}
                      unsaved={appSettings.unsaved}
                    />
                  </>
                )
              }
            />

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {mode === 'market' ? (
                <ExploreMarket apps={dialogApps} loading={dialogAppsLoading} />
              ) : failure ? (
                <ConversationUnavailable
                  failure={failure}
                  titleAs="h2"
                  onRetry={() => {
                    if (appFailure) void readApp()
                    if (conversation.failure && conversationId)
                      void fetchConversationDetail(selectedApp, conversationId)
                  }}
                  onNewChat={() =>
                    currentApp
                      ? openConversation()
                      : void navigate(ROUTES.EXPLORE)
                  }
                />
              ) : isOpening ? (
                <ConversationSkeleton />
              ) : isEmptyThread ? (
                <ExploreEmpty
                  app={currentApp}
                  composer={
                    <>
                      {note}
                      <div ref={emptyComposer}>{composer}</div>
                    </>
                  }
                  onSuggestion={setInputValue}
                />
              ) : (
                <>
                  <div ref={thread} className="min-h-0 flex-1">
                    <SessionTurnContext.Provider
                      value={
                        selectedApp &&
                        activeConversationKey &&
                        selectedConversationDetail?.id === activeConversationKey
                          ? {
                              chatId: selectedApp,
                              sessionId: activeConversationKey,
                              busy:
                                editing || isStreaming || isLoadingConversation,
                              run: runEdit,
                              apply: (turn, updated) =>
                                transcript.setMessages((prev) =>
                                  applyTurnChange(prev, turn, updated),
                                ),
                            }
                          : null
                      }
                    >
                      <ExploreThread
                        transcript={transcript}
                        isStreaming={isStreaming}
                        onCopy={handleCopyContent}
                        onRegenerate={askAgain.regenerate}
                        onEdit={askAgain.askEdited}
                        onQuote={askAbout}
                      />
                    </SessionTurnContext.Provider>
                  </div>
                  <div className="shrink-0 px-space-sm pt-space-xs pb-space-sm sm:px-space-lg sm:pb-space-md">
                    <ComposerEntrance
                      origin={dockFrom}
                      focusTarget={composerInput}
                      className="mx-auto w-full max-w-2xl"
                    >
                      {note}
                      <MessageQueue
                        items={queue.items}
                        paused={queue.paused}
                        running={isStreaming}
                        onSendNow={queue.sendNow}
                        onEdit={editQueued}
                        onRemove={queue.take}
                        onResume={queue.resume}
                        focusComposer={focusComposer}
                      />
                      {composer}
                    </ComposerEntrance>
                  </div>
                </>
              )}
            </div>
          </div>

          {mode === 'chat' && (
            <ChatSettingsPanel
              key={selectedApp}
              open={settingsPanelOpen}
              onClose={closeSettings}
              onCancel={() => {
                appSettings.cancel()
                closeSettings()
              }}
              unsaved={appSettings.unsaved}
              studioHref={
                selectedApp
                  ? `${ROUTES.STUDIO_CREATE_APP}?dialog_id=${encodeURIComponent(selectedApp)}`
                  : undefined
              }
              settings={appSettings.settings}
              onSettingsChange={appSettings.change}
              onSave={appSettings.save}
              saving={appSettings.saving}
              loading={appSettings.loading}
              knowledgeBases={knowledgeBases}
              rerankModels={rerankModels}
              llmModels={myLLMs}
              modelRequest={modelRequest}
              onLoadKnowledgeBases={loadKnowledgeBases}
            />
          )}
        </div>
      </div>
      <ConfirmDialog
        open={askAgain.confirming}
        onOpenChange={askAgain.setConfirming}
        title={t('explore.regenerate.title')}
        description={t('explore.regenerate.laterTurns', {
          count: askAgain.laterTurns,
        })}
        confirmLabel={t('chat.actions.regenerate')}
        variant="destructive"
        icon={<RotateCw />}
        returnFocus={askAgain.returnFocus}
        onConfirm={askAgain.confirm}
      />
    </ChatWorkspace>
  )
}
