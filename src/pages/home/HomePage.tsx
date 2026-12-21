/**
 * 首页组件
 *
 * 功能：
 * - 欢迎界面：问候语、输入框、起步卡片、继续工作
 * - 对话界面：消息列表、输入框、工具栏；首条消息发出后输入框从居中滑到底部
 * - 支持 @技能 和 @应用
 * - 应用历史对话选择（加载历史消息并继续对话）
 * - 模型/MCP 对话：附件、MCP 调用选项、本次访问内的对话列表
 */

import { OpenImageComposer } from '@/pages/home/utils/chat-images'
import { useCallback, useEffect, useRef, useState } from 'react'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { whenSettled } from '@/lib/idle'
import { useAuthStore } from '@/stores/auth'
import { useHomeStore } from '@/stores/home'
import { useTranscript } from '@/lib/chat/transcript-store'
import { WelcomeSection } from './components/WelcomeSection'
import {
  HomeMotion,
  readComposerOrigin,
  type ComposerOrigin,
} from './components/composer-entrance'
import { useHomeChat } from './hooks'
import { HomeMethodsContext, useHomeMethods } from './hooks/use-home-methods'
import {
  HomeAttachmentsContext,
  useHomeAttachments,
} from './hooks/use-home-attachments'
import { HomeDropOverlay } from './components/home-drop-overlay'
import { NEW_CONVERSATION_DRAFT, useHomeDrafts } from './hooks/use-home-drafts'

// The conversation view (answer rendering, citations, the workspace panels)
// is the larger half of Home, and the welcome screen needs none of it. It is
// fetched as soon as the welcome screen is idle, so a first message finds it
// ready.
const loadChatSection = () => import('./components/ChatSection')
const ChatSection = lazyPanel(async () => ({
  default: (await loadChatSection()).ChatSection,
}))

const HomeMethodPanel = lazyPanel(async () => ({
  default: (await import('./components/home-methods')).HomeMethodPanel,
}))
const ImageComposer = lazyPanel(async () => ({
  default: (await import('./components/chat-image-composer')).ChatImageComposer,
}))

export const HomePage = () => {
  useEffect(
    () =>
      whenSettled(() => {
        // A missed preload is harmless. Opening the chat loads it again.
        void loadChatSection().catch(() => undefined)
      }),
    [],
  )

  const user = useAuthStore((state) => state.user)

  // 从 store 获取状态
  const {
    selectedMCPIds,
    selectedMCPServers,
    selectedModelId,
    selectedApps,
    selectedConversationId,
    selectConversation,
    newChatRequest,
  } = useHomeStore()

  // 当前选中的应用（单选）
  const selectedApp = selectedApps.length > 0 ? selectedApps[0] : null

  // 草稿与请求都按身份隔离；草稿另按会话区分，只留在内存中
  const identity = `${user?.id ?? ''}:${user?.tenant_id ?? ''}`
  const draftKey = selectedConversationId ?? NEW_CONVERSATION_DRAFT
  const {
    draft: inputValue,
    setDraft: setInputValue,
    clearDraft,
    moveDraft,
  } = useHomeDrafts(identity, draftKey)

  // 新会话拿到服务端 id 时迁移草稿，生成期间写下的下一条不会丢失
  const handleConversationIdChange = useCallback(
    (conversationId: string | null) => {
      if (conversationId) moveDraft(NEW_CONVERSATION_DRAFT, conversationId)
      selectConversation(conversationId)
    },
    [moveDraft, selectConversation],
  )

  // 对话逻辑
  const {
    transcript,
    isStreaming,
    isLoadingHistory,
    isSendPending,
    currentConversationId,
    runSend,
    updateMessages,
    sendImage,
    imageDraft,
    setImageDraft,
    sendMessage,
    retryAnswer,
    stopStreaming,
    localThreads,
    startNewChat,
    openLocalThread,
  } = useHomeChat({
    selectedMCPIds,
    selectedMCPServers,
    selectedModelId,
    selectedApp,
    selectedConversationId,
    identity,
    onConversationIdChange: handleConversationIdChange,
  })

  // "New chat" from the shortcut, palette, rail or panel: a model or MCP chat
  // is set aside like the thread header's button does (an app conversation
  // already cleared with its id), and the composer takes focus.
  const handledNewChat = useRef(newChatRequest)
  useEffect(() => {
    if (handledNewChat.current === newChatRequest) return
    handledNewChat.current = newChatRequest
    if (!selectedApp) startNewChat()
    const frame = requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>('[data-home-composer] textarea')
        ?.focus(),
    )
    return () => cancelAnimationFrame(frame)
  }, [newChatRequest, selectedApp, startNewChat])

  // 模型/MCP 回合的附件；应用对话没有附件合同
  // 拖入文件的范围是整个首页；元素放在 state 里，监听随它挂载
  const [dropTarget, setDropTarget] = useState<HTMLDivElement | null>(null)
  const attachments = useHomeAttachments(!selectedApp, dropTarget)

  // 是否显示欢迎界面（加载历史对话时显示对话界面）
  const isEmpty = useTranscript(transcript, (state) => state.ids.length === 0)
  const showWelcome = isEmpty && !isStreaming && !isLoadingHistory

  // 首条消息从欢迎页发出时记下输入框位置，对话界面的输入框从这里滑到底部
  const welcomeComposer = useRef<HTMLDivElement>(null)
  const [dockFrom, setDockFrom] = useState<ComposerOrigin | null>(null)

  // 处理发送：只有被接纳的那份草稿才清空，被拒绝时保留输入
  const methods = useHomeMethods({
    identity,
    draftKey,
    goal: inputValue,
    model: selectedModelId,
    blocked:
      !!selectedApp ||
      !!selectedMCPIds.length ||
      !!attachments.files.length ||
      isSendPending ||
      isLoadingHistory,
  })
  const submit = () => {
    if (attachments.enabled && (attachments.uploading || attachments.hasError))
      return
    const origin = showWelcome
      ? readComposerOrigin(welcomeComposer.current)
      : null
    if (methods.choices.length && methods.blocked) return
    const accepted = methods.choices.length
      ? sendMessage(inputValue, [], { methods: methods.choices })
      : sendMessage(
          inputValue,
          attachments.enabled ? attachments.readyFiles() : [],
        )
    if (accepted === false) return
    if (methods.choices.length) methods.clear()
    clearDraft(draftKey, inputValue)
    if (attachments.enabled) attachments.reset()
    if (!origin) return
    setDockFrom(origin)
    // The docked composer reads the origin once on mount; a send that never
    // left the welcome view must not move a later conversation's composer.
    void Promise.resolve(accepted).finally(() =>
      setDockFrom((current) => (current === origin ? null : current)),
    )
  }
  const handleSend = () => {
    if (methods.choices.length) methods.review()
    else submit()
  }

  return (
    <HomeMotion>
      <OpenImageComposer.Provider
        value={isSendPending || isLoadingHistory ? null : setImageDraft}
      >
        <HomeMethodsContext.Provider value={methods}>
          <HomeAttachmentsContext.Provider value={attachments}>
            <div
              ref={setDropTarget}
              className="flex h-full flex-col bg-surface"
            >
              {attachments.dragging && <HomeDropOverlay />}
              {showWelcome ? (
                <WelcomeSection
                  composerRef={welcomeComposer}
                  inputValue={inputValue}
                  onInputChange={setInputValue}
                  onSend={handleSend}
                  isSendPending={isSendPending}
                  localThreads={selectedApp ? [] : localThreads}
                  onOpenLocalThread={openLocalThread}
                />
              ) : (
                <ChatSection
                  currentConversationId={currentConversationId}
                  runSend={runSend}
                  updateMessages={updateMessages}
                  transcript={transcript}
                  inputValue={inputValue}
                  onInputChange={setInputValue}
                  onSend={handleSend}
                  onStop={stopStreaming}
                  isStreaming={isStreaming}
                  isLoadingHistory={isLoadingHistory}
                  isSendPending={isSendPending}
                  composerOrigin={dockFrom}
                  localThreads={selectedApp ? [] : localThreads}
                  onOpenLocalThread={openLocalThread}
                  onNewChat={selectedApp ? undefined : startNewChat}
                  onRetry={retryAnswer}
                />
              )}
            </div>
            {imageDraft && (
              <ImageComposer
                initialPrompt={inputValue}
                draft={imageDraft}
                sendImage={sendImage}
                onClose={() => setImageDraft(null)}
                onSent={(session) =>
                  clearDraft(session ?? draftKey, inputValue)
                }
              />
            )}
          </HomeAttachmentsContext.Provider>
          {methods.panel && (
            <HomeMethodPanel
              key={methods.scope}
              desk={methods}
              submit={submit}
            />
          )}
        </HomeMethodsContext.Provider>
      </OpenImageComposer.Provider>
    </HomeMotion>
  )
}

export default HomePage
