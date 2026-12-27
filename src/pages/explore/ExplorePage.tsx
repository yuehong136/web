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
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import type { RetrievalDepth } from '@/api/conversation'
import { hasKnowledgeSearch } from '@/lib/chat/retrieval-depth'
import { withQuote } from '@/lib/chat/quoted-question'
import { useTranscript } from '@/lib/chat/transcript-store'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import { toast } from '@/lib/toast'
import { uploadConfig } from '@/config/chat'
import { ROUTES } from '@/constants'
import { findFirstEnabledModelByType } from '@/stores/model'
import { useModelSelectorRequest } from '@/hooks/use-model-selector-request'
import { ModelOwner } from '@/hooks/model-owner'
import { useDialogApps } from '@/hooks/use-dialog-apps'
import { useKnowledgeBases, useRerankModels } from '@/hooks/use-chat-settings'
import { useChatUpload } from '@/hooks/use-chat-upload'
import { useDialogConversations } from './hooks/use-dialog-conversations'
import { useExploreDraft } from './hooks/use-explore-draft'
import { useExploreDrop } from './hooks/use-explore-drop'
import { useExploreSettings } from './hooks/use-explore-settings'
import { useTranslation } from 'react-i18next'
import { ChatSettingsPanel } from '@/components/chat/ChatSettingsPanel'
import { SessionTurnContext } from '@/components/chat/session-turn-actions'
import { applyTurnChange } from '@/lib/chat/session-turn'
import { useSubmitGate } from '@/hooks/use-submit-gate'
import { ChatWorkspace } from '@/components/chat/chat-workspace'
import { ChatThreadHeader } from '@/components/chat/chat-thread-header'
import type { ChatComposerRef } from '@/components/chat/chat-composer'
import { ComposerEntrance } from '@/components/chat/composer-entrance'
import {
  readComposerOrigin,
  type ComposerOrigin,
} from '@/components/chat/composer-origin'
import { MessageQueue } from '@/components/chat/message-queue'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { ExploreSidebar, type ExploreTab } from './components/explore-sidebar'
import {
  ExploreAppModel,
  ExploreDraftComposer,
} from './components/explore-composer'
import { ExploreDropOverlay } from './components/explore-drop-overlay'
import { ExploreEmpty } from './components/explore-empty'
import { ExploreMarket } from './components/explore-market'
import { ExploreSettingsButton } from './components/explore-settings-button'
import { ExploreThread } from './components/explore-thread'

export const ExplorePage: FC = () => {
  const apps = useDialogApps()
  const [choice, setSelectedApp] = useState<string>()
  const selectedApp =
    choice ?? apps.data?.find((app) => app.status === '1')?.id ?? ''
  const current = apps.data?.find((app) => app.id === selectedApp)
  const owner = selectedApp
    ? current?.tenant_id || null
    : apps.isLoading
      ? null
      : undefined
  return (
    <ModelOwner.Provider value={owner}>
      <ExploreWorkspace {...{ apps, selectedApp, setSelectedApp }} />
    </ModelOwner.Provider>
  )
}

function ExploreWorkspace({
  apps,
  selectedApp,
  setSelectedApp,
}: {
  apps: ReturnType<typeof useDialogApps>
  selectedApp: string
  setSelectedApp: (id: string) => void
}) {
  const { t } = useTranslation()
  const { myLLMs, modelRequest } = useModelSelectorRequest()

  const {
    data: dialogApps = [],
    isLoading: dialogAppsLoading,
    error: dialogAppsError,
  } = apps

  const [comparing, setComparing] = useState(false)
  const [activeTab, setActiveTab] = useState<ExploreTab>('workspace')
  const [mode, setMode] = useState<'chat' | 'market'>('chat')
  const conversation = useExploreConversation()
  const {
    transcript,
    selectedConversationDetail,
    activeConversationKey,
    isStreaming,
    isLoadingConversation,
    resetConversation,
    fetchConversationDetail,
    abortChat,
  } = conversation
  // The page follows only whether there is a thread; its rows follow the rest.
  const isEmptyThread = useTranscript(
    transcript,
    (state) => state.ids.length === 0,
  )
  const drafting = useExploreDraft()
  const { draft, setText: setInputValue, quote, setQuote } = drafting
  const [selectedModel, setSelectedModel] = useState<string | null>(null)
  const [settingsPanelOpen, setSettingsPanelOpen] = useState(false)
  const settingsButton = useRef<HTMLButtonElement>(null)
  const closeSettings = () => {
    setSettingsPanelOpen(false)
    settingsButton.current?.focus()
  }

  // 附件面板；拖入文件时自动打开，松手即上传
  const [headerOpen, setHeaderOpen] = useState(false)
  const [depth, chooseDepth] = useState<RetrievalDepth>()
  const [enableInternet, setEnableInternet] = useState(false)

  const appSettings = useExploreSettings(selectedApp)
  const currentApp = dialogApps.find((app) => app.id === selectedApp)
  const canSearch = hasKnowledgeSearch(currentApp, appSettings.saved)
  const retrievalDepth = canSearch ? depth : undefined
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

  // Files and the quote belong to the conversation they were added in.
  const clearAdditions = useCallback(() => {
    clearUploadFiles()
    setQuote('')
  }, [clearUploadFiles, setQuote])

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
    chooseDepth(queue.items.find((item) => item.id === id)?.retrievalDepth)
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
    chooseDepth(undefined)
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

  const handleDiscoverClick = useCallback(() => {
    resetConversation()
    clearAdditions()
    setMode('market')
    chooseDepth(undefined)
    setSelectedApp('')
  }, [clearAdditions, resetConversation, setSelectedApp])

  const handleAppSelect = useCallback(
    (appId: string) => {
      setMode('chat')
      chooseDepth(undefined)
      setSelectedApp(appId)
      setActiveTab('workspace')
      resetConversation()
      clearAdditions()
    },
    [clearAdditions, resetConversation, setSelectedApp],
  )

  const handleTopicsClick = useCallback(() => {
    chooseDepth(undefined)
    setActiveTab('topics')
    setMode('chat')
    resetConversation()
    clearAdditions()
  }, [clearAdditions, resetConversation])

  const handleConversationSelect = useCallback(
    (key?: string) => {
      chooseDepth(undefined)
      clearAdditions()
      if (key && selectedApp) void fetchConversationDetail(selectedApp, key)
      else resetConversation()
    },
    [clearAdditions, fetchConversationDetail, resetConversation, selectedApp],
  )

  const changes = useExploreConversationChanges({
    conversation,
    conversations: dialogConversations,
    selectedApp,
    openConversation: handleConversationSelect,
  })

  const appName = currentApp?.name || t('explore.assistantFallback')
  const conversationTitle = activeTab === 'topics' ? changes.title : undefined
  if (comparing) {
    return (
      <ExploreModelComparison
        key={selectedApp}
        appId={selectedApp}
        appName={appName}
        providers={myLLMs ?? {}}
        settings={appSettings.saved}
        initialModel={appSettings.saved.llmId || selectedModel || undefined}
        canSearch={canSearch}
        internetAvailable={internetAvailable}
        onClose={() => {
          setComparing(false)
          requestAnimationFrame(focusComposer)
        }}
      />
    )
  }
  // On the topics tab a chosen conversation has to load first.
  const showComposer =
    activeTab !== 'topics' ||
    !activeConversationKey ||
    !!selectedConversationDetail
  const composer = showComposer ? (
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
      onRetrievalDepthChange={canSearch ? chooseDepth : undefined}
      internet={enableInternet}
      onInternetChange={setEnableInternet}
      internetAvailable={internetAvailable}
      model={
        appSettings.saved.llmId ? (
          <ExploreAppModel reference={appSettings.saved.llmId} />
        ) : undefined
      }
    />
  ) : null

  return (
    <ChatWorkspace
      scopeKey={`${selectedApp}:${activeConversationKey ?? 'draft'}`}
    >
      <div ref={dropContainerRef} className="flex h-full min-h-0 bg-surface">
        {isDragging && <ExploreDropOverlay />}

        <ExploreSidebar
          activeTab={activeTab}
          mode={mode}
          selectedApp={selectedApp}
          dialogApps={dialogApps}
          dialogAppsLoading={dialogAppsLoading}
          dialogAppsError={dialogAppsError}
          dialogConversations={changes.conversations}
          dialogConversationsLoading={dialogConversationsLoading}
          dialogConversationsError={dialogConversationsError}
          dialogConversationsPaging={dialogConversationsPaging}
          activeConversationKey={activeConversationKey}
          failedConversationNames={changes.failedNames}
          t={t}
          onTabChange={setActiveTab}
          onTopicsClick={handleTopicsClick}
          onDiscoverClick={handleDiscoverClick}
          onAppSelect={handleAppSelect}
          onCreateConversation={changes.create}
          onConversationSelect={handleConversationSelect}
          onRenameConversation={changes.rename}
          onDiscardConversationName={changes.discardRename}
          onDeleteConversation={changes.remove}
        />

        <div className="flex min-w-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            <ChatThreadHeader
              title={
                mode === 'market'
                  ? t('explore.header.market')
                  : conversationTitle || appName
              }
              identity={
                mode === 'chat' && currentApp && conversationTitle ? (
                  <>
                    <EntityAvatar
                      name={currentApp.name}
                      src={currentApp.icon}
                      seed={currentApp.id}
                      size="2xs"
                    />
                    <span className="truncate">{currentApp.name}</span>
                  </>
                ) : undefined
              }
              actions={
                mode === 'chat' && (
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
                <ExploreMarket
                  apps={dialogApps}
                  loading={dialogAppsLoading}
                  onOpenApp={handleAppSelect}
                />
              ) : isEmptyThread ? (
                <ExploreEmpty
                  app={currentApp}
                  composer={
                    composer && <div ref={emptyComposer}>{composer}</div>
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
                  {composer && (
                    <div className="shrink-0 px-space-sm pt-space-xs pb-space-sm sm:px-space-lg sm:pb-space-md">
                      <ComposerEntrance
                        origin={dockFrom}
                        focusTarget={composerInput}
                        className="mx-auto w-full max-w-2xl"
                      >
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
                  )}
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
