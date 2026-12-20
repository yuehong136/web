import { useExploreConversation } from '@/pages/explore/hooks/use-explore-conversation'
import { useExploreSend } from '@/pages/explore/hooks/use-explore-send'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FC,
} from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { useTranscript } from '@/lib/chat/transcript-store'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import { toast } from '@/lib/toast'
import { uploadConfig } from '@/config/chat'
import { findFirstEnabledModelByType } from '@/stores/model'
import { useModelSelectorRequest } from '@/hooks/use-model-selector-request'
import { ModelOwner } from '@/hooks/model-owner'
import { useDialogApps } from '@/hooks/use-dialog-apps'
import {
  useChatSettings,
  useKnowledgeBases,
  useRerankModels,
} from '@/hooks/use-chat-settings'
import { useChatUpload } from '@/hooks/use-chat-upload'
import { useDialogConversations } from './hooks/use-dialog-conversations'
import { useExploreDraft } from './hooks/use-explore-draft'
import { useExploreDrop } from './hooks/use-explore-drop'
import { conversationAPI } from '@/api/conversation'
import { useTranslation } from 'react-i18next'
import {
  ChatSettingsPanel,
  defaultChatSettings,
  type ChatSettings,
} from '@/components/chat/ChatSettingsPanel'
import { SessionTurnContext } from '@/components/chat/session-turn-actions'
import { applyTurnChange } from '@/lib/chat/session-turn'
import { useSubmitGate } from '@/hooks/use-submit-gate'
import { ChatWorkspace } from '@/components/chat/chat-workspace'
import { ChatThreadHeader } from '@/components/chat/chat-thread-header'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { ExploreSidebar, type ExploreTab } from './components/explore-sidebar'
import {
  ExploreAppModel,
  ExploreDraftComposer,
} from './components/explore-composer'
import { ExploreDropOverlay } from './components/explore-drop-overlay'
import { ExploreEmpty } from './components/explore-empty'
import { ExploreMarket } from './components/explore-market'
import { ExploreThread } from './components/explore-thread'

/** The same list on every render while an app's conversations are not loaded. */
const NO_CONVERSATIONS: never[] = []

export const ExplorePage: FC = () => {
  const apps = useDialogApps()
  const [selectedApp, setSelectedApp] = useState('')
  const current = apps.data?.find((app) => app.id === selectedApp)
  if (!selectedApp && !apps.isLoading) {
    const active = apps.data?.find((app) => app.status === '1')
    if (active) setSelectedApp(active.id)
  }
  const owner = selectedApp
    ? current?.tenant_id || null
    : apps.isLoading
      ? null
      : undefined
  return (
    <ModelOwner.Provider value={owner}>
      <ExploreWorkspace
        apps={apps}
        selectedApp={selectedApp}
        setSelectedApp={setSelectedApp}
      />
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

  // 状态管理
  const [activeTab, setActiveTab] = useState<ExploreTab>('workspace')
  const [mode, setMode] = useState<'chat' | 'market'>('chat')
  const conversation = useExploreConversation()
  const {
    transcript,
    selectedConversationDetail,
    setSelectedConversationDetail,
    activeConversationKey,
    isStreaming,
    isLoadingConversation,
    captureSession,
    resetConversation,
    fetchConversationDetail,
    abortChat,
  } = conversation
  // The page follows only whether there is a thread; its rows follow the rest.
  const isEmptyThread = useTranscript(
    transcript,
    (state) => state.ids.length === 0,
  )
  const { draft, setText: setInputValue } = useExploreDraft()
  const [selectedModel, setSelectedModel] = useState<string | null>(null)
  const [renamingConversationId, setRenamingConversationId] = useState<
    string | null
  >(null)
  const [newConversationName, setNewConversationName] = useState('')
  const [settingsPanelOpen, setSettingsPanelOpen] = useState(false)
  const [chatSettings, setChatSettings] =
    useState<ChatSettings>(defaultChatSettings)

  // 附件面板；拖入文件时自动打开，松手即上传
  const [headerOpen, setHeaderOpen] = useState(false)
  const openAttachments = useCallback(() => setHeaderOpen(true), [])
  const addFileRef = useRef<(file: File) => void>(() => {})
  const dropFiles = useCallback((files: FileList) => {
    for (const file of Array.from(files)) addFileRef.current(file)
  }, [])
  const { containerRef: dropContainerRef, isDragging } = useExploreDrop(
    openAttachments,
    dropFiles,
  )

  // 深度研究与联网搜索（联网需要应用配置 Tavily Key）
  const [enableReasoning, setEnableReasoning] = useState(false)
  const [enableInternet, setEnableInternet] = useState(false)

  // 获取选中应用的详情和设置
  const {
    settings: dialogSettings,
    loading: settingsLoading,
    error: settingsError,
    saving: savingSettings,
    saveSettings,
  } = useChatSettings(selectedApp || undefined)
  const internetAvailable = Boolean(dialogSettings.tavilyApiKey?.trim())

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
  useEffect(() => {
    addFileRef.current = addFile
  }, [addFile])

  const { knowledgeBases, loadKnowledgeBases } = useKnowledgeBases()
  const rerankModels = useRerankModels(myLLMs)

  const [previousSettings, setPreviousSettings] = useState({
    app: selectedApp,
    settings: dialogSettings,
  })
  if (
    previousSettings.app !== selectedApp ||
    previousSettings.settings !== dialogSettings
  ) {
    setPreviousSettings({ app: selectedApp, settings: dialogSettings })
    setChatSettings(dialogSettings)
  }

  // 获取选中应用的对话列表
  const {
    data: dialogConversationsData,
    isLoading: dialogConversationsLoading,
    error: dialogConversationsError,
    refetch: refetchConversations,
  } = useDialogConversations(
    selectedApp,
    !!selectedApp && activeTab === 'topics',
  )

  const dialogConversations = dialogConversationsData || NO_CONVERSATIONS
  const uploadedAttachments = useMemo(
    () => getUploadedFiles(),
    [getUploadedFiles],
  )
  const hasUploadingFiles =
    isUploading || uploadFiles.some((file) => file.status === 'uploading')
  const { isPending: editing, run: runEdit } = useSubmitGate()
  const canSend =
    !editing && !isStreaming && !isLoadingConversation && !hasUploadingFiles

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

  const handleSendMessage = useExploreSend({
    conversation,
    selectedApp,
    appModelReference: dialogSettings.llmId,
    selectedModel,
    settings: chatSettings,
    enableReasoning,
    enableInternet: enableInternet && internetAvailable,
    uploadedAttachments,
    clearUploadFiles,
    setInputValue,
    refetchConversations,
  })

  const handleRegenerateMessage = useCallback(
    (assistantMessageIndex: number) => {
      if (isStreaming || editing) return

      // 找到这个助手消息之前的用户消息
      const messages = transcript.getMessages()
      const userMessageIndex = assistantMessageIndex - 1
      if (userMessageIndex < 0 || messages[userMessageIndex]?.role !== 'user') {
        toast.error(t('explore.toast.missingUserMessage'))
        return
      }

      const userContent = messages[userMessageIndex].content
      const userFiles = messages[userMessageIndex].files || []
      // 保留用户消息之前的所有消息（不包括用户消息本身，因为 handleSendMessage 会重新添加）
      const baseMessages = messages.slice(0, userMessageIndex)

      // 先立即更新 UI，移除当前用户消息和助手消息
      transcript.setMessages(baseMessages)

      void handleSendMessage(userContent, baseMessages, userFiles)
    },
    [handleSendMessage, isStreaming, editing, transcript, t],
  )

  // The sidebar panel is drawn again only when one of its props changes, so
  // the handlers it receives stay the same between renders of the page.
  // 新建对话
  const handleCreateConversation = useCallback(async () => {
    if (!selectedApp) return
    const isCurrent = captureSession()

    try {
      const newConversation = await conversationAPI.createConversation(
        selectedApp,
        t('explore.conversations.fallbackName'),
      )

      if (!isCurrent()) return
      refetchConversations()
      if (newConversation?.id) {
        clearUploadFiles()
        void fetchConversationDetail(selectedApp, newConversation.id)
      }
    } catch (error) {
      console.error('Failed to create conversation:', error)
    }
  }, [
    captureSession,
    clearUploadFiles,
    fetchConversationDetail,
    refetchConversations,
    selectedApp,
    t,
  ])

  // 重命名对话
  const confirmRenameConversation = async () => {
    if (!renamingConversationId || !newConversationName.trim() || !selectedApp)
      return
    const isCurrent = captureSession()

    try {
      await conversationAPI.renameConversation(
        selectedApp,
        renamingConversationId,
        newConversationName.trim(),
      )

      refetchConversations()

      if (!isCurrent()) return
      if (selectedConversationDetail?.id === renamingConversationId) {
        setSelectedConversationDetail((prev) =>
          prev ? { ...prev, name: newConversationName.trim() } : prev,
        )
      }

      setRenamingConversationId(null)
      setNewConversationName('')
    } catch (error) {
      console.error('Failed to rename conversation:', error)
    }
  }

  const currentApp = dialogApps.find((app) => app.id === selectedApp)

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
    clearUploadFiles()
    setMode('market')
    setSelectedApp('')
  }, [clearUploadFiles, resetConversation, setSelectedApp])

  const handleAppSelect = useCallback(
    (appId: string) => {
      setMode('chat')
      setSelectedApp(appId)
      setActiveTab('workspace')
      resetConversation()
      clearUploadFiles()
    },
    [clearUploadFiles, resetConversation, setSelectedApp],
  )

  const handleTopicsClick = useCallback(() => {
    setActiveTab('topics')
    setMode('chat')
    resetConversation()
    clearUploadFiles()
  }, [clearUploadFiles, resetConversation])

  const handleConversationSelect = useCallback(
    (key?: string) => {
      clearUploadFiles()
      if (key && selectedApp) void fetchConversationDetail(selectedApp, key)
      else resetConversation()
    },
    [clearUploadFiles, fetchConversationDetail, resetConversation, selectedApp],
  )

  const handleRenameConversation = useCallback(
    (conversationId: string, name: string) => {
      setRenamingConversationId(conversationId)
      setNewConversationName(name)
    },
    [],
  )

  const handleCloseRenameConversation = () => {
    setRenamingConversationId(null)
    setNewConversationName('')
  }

  const handleDeleteConversation = useCallback(
    async (conversationId: string) => {
      const isCurrent = captureSession()
      try {
        await conversationAPI.removeConversations(selectedApp, [conversationId])
        refetchConversations()
        if (isCurrent() && activeConversationKey === conversationId) {
          resetConversation()
          clearUploadFiles()
        }
        toast.success(t('explore.conversations.deleted'))
      } catch (error) {
        console.error('Failed to delete conversation:', error)
        toast.error(t('explore.conversations.deleteFailed'))
      }
    },
    [
      activeConversationKey,
      captureSession,
      clearUploadFiles,
      refetchConversations,
      resetConversation,
      selectedApp,
      t,
    ],
  )

  const appName = currentApp?.name || t('explore.assistantFallback')
  const conversationTitle =
    activeTab === 'topics' ? selectedConversationDetail?.name : undefined
  const showComposer = activeTab !== 'topics' || !!selectedConversationDetail
  const composer = showComposer ? (
    <ExploreDraftComposer
      draft={draft}
      canSend={canSend}
      onSubmit={(message) => void handleSendMessage(message)}
      onStop={abortChat}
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
      reasoning={enableReasoning}
      onReasoningChange={setEnableReasoning}
      internet={enableInternet}
      onInternetChange={setEnableInternet}
      internetAvailable={internetAvailable}
      model={
        dialogSettings.llmId ? (
          <ExploreAppModel reference={dialogSettings.llmId} />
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
          dialogConversations={dialogConversations}
          dialogConversationsLoading={dialogConversationsLoading}
          dialogConversationsError={dialogConversationsError}
          activeConversationKey={activeConversationKey}
          renamingConversationId={renamingConversationId}
          newConversationName={newConversationName}
          t={t}
          onTabChange={setActiveTab}
          onTopicsClick={handleTopicsClick}
          onDiscoverClick={handleDiscoverClick}
          onAppSelect={handleAppSelect}
          onCreateConversation={handleCreateConversation}
          onConversationSelect={handleConversationSelect}
          onRenameConversation={handleRenameConversation}
          onDeleteConversation={handleDeleteConversation}
          onConfirmRenameConversation={confirmRenameConversation}
          onNewConversationNameChange={setNewConversationName}
          onCloseRenameConversation={handleCloseRenameConversation}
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
                  <Tooltip content={t('explore.header.chatSettings')} asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('explore.header.chatSettings')}
                      aria-pressed={settingsPanelOpen}
                      onClick={() => setSettingsPanelOpen(!settingsPanelOpen)}
                    >
                      <SlidersHorizontal aria-hidden="true" />
                    </Button>
                  </Tooltip>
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
                  composer={composer}
                  onSuggestion={setInputValue}
                />
              ) : (
                <>
                  <div className="min-h-0 flex-1">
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
                        onRegenerate={handleRegenerateMessage}
                      />
                    </SessionTurnContext.Provider>
                  </div>
                  {composer && (
                    <div className="shrink-0 px-space-sm pt-space-xs pb-space-sm sm:px-space-lg sm:pb-space-md">
                      <div className="mx-auto w-full max-w-2xl">{composer}</div>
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
              onClose={() => setSettingsPanelOpen(false)}
              settings={chatSettings}
              onSettingsChange={setChatSettings}
              onSave={
                selectedApp && !settingsError
                  ? () => saveSettings(chatSettings)
                  : undefined
              }
              saving={savingSettings}
              loading={settingsLoading}
              knowledgeBases={knowledgeBases}
              rerankModels={rerankModels}
              llmModels={myLLMs}
              modelRequest={modelRequest}
              onLoadKnowledgeBases={loadKnowledgeBases}
            />
          )}
        </div>
      </div>
    </ChatWorkspace>
  )
}
