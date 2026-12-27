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
import { withQuote } from '@/lib/chat/quoted-question'
import { useTranscript } from '@/lib/chat/transcript-store'
import { WelcomeSection } from './components/WelcomeSection'
import {
  readComposerOrigin,
  type ComposerOrigin,
} from '@/components/chat/composer-origin'
import { useHomeChat } from './hooks'
import { HomeMethodsContext, useHomeMethods } from './hooks/use-home-methods'
import {
  HomeAttachmentsContext,
  useHomeAttachments,
} from './hooks/use-home-attachments'
import { HomeDropOverlay } from './components/home-drop-overlay'
import { useHomeDrafts } from './hooks/use-home-drafts'
import { useHomeQuestion } from './hooks/use-home-question'
import { NEW_CONVERSATION_DRAFT, useHomeSession } from './session/home-session'
import { answerNewChat } from './session/threads'

// The conversation view (answer rendering, citations, the workspace panels)
// is the larger half of Home, and the welcome screen needs none of it. It is
// fetched as soon as the welcome screen is idle, so a first message finds it
// ready and the composer starts moving at once, with no placeholder between.
const ChatSection = lazyPanel(async () => ({
  default: (await import('./components/ChatSection')).ChatSection,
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
        void ChatSection.preload()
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
    retrievalDepth,
    setRetrievalDepth,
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
    quote,
    setQuote,
    clearQuote,
    reopenMessage,
    moveDraft,
  } = useHomeDrafts(identity, draftKey)

  // Someone who starts typing is about to need the conversation view. On a
  // slow connection that can be long before the page has settled.
  const drafting = inputValue !== ''
  useEffect(() => {
    if (drafting) void ChatSection.preload()
  }, [drafting])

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
    queue,
    scrollMemory,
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
  // is set aside like the thread header's button does, and the composer takes
  // focus. An app conversation usually went with its id; one that is only being
  // created has none yet. The session counts the requests, so one made on
  // another page is answered on arrival.
  const session = useHomeSession(identity)
  useEffect(() => {
    if (!answerNewChat(session, newChatRequest)) return
    startNewChat()
    const frame = requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>('[data-home-composer] textarea')
        ?.focus(),
    )
    return () => cancelAnimationFrame(frame)
  }, [session, newChatRequest, startNewChat])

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

  const sendFromWelcome = (send: () => Promise<void> | false) => {
    const origin = showWelcome
      ? readComposerOrigin(welcomeComposer.current)
      : null
    const accepted = send()
    if (accepted === false || !origin) return accepted
    setDockFrom(origin)
    // The docked composer reads the origin once on mount; a send that never
    // left the welcome view must not move a later conversation's composer.
    void Promise.resolve(accepted).finally(() => {
      setDockFrom((current) => (current === origin ? null : current))
      // The conversation could not be created: the question is back in the
      // welcome composer, and so is the focus.
      requestAnimationFrame(() => {
        if (document.activeElement === document.body)
          welcomeComposer.current?.querySelector('textarea')?.focus()
      })
    })
    return accepted
  }

  // A question asked in the command palette, on any page. A new conversation
  // would drop the messages still queued in this one.
  useHomeQuestion({
    identity,
    busy: isStreaming || isSendPending || queue.items.length > 0,
    isEmpty,
    draft: inputValue,
    setDraft: setInputValue,
    startNewChat,
    loadView: ChatSection.preload,
    send: (text) => sendFromWelcome(() => sendMessage(text)),
  })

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
    if (methods.choices.length && methods.blocked) return
    const question = withQuote(quote, inputValue)
    const accepted = sendFromWelcome(() => {
      if (methods.choices.length)
        return sendMessage(question, [], { methods: methods.choices })
      if (selectedApp && retrievalDepth !== undefined)
        return sendMessage(question, [], { retrievalDepth })
      return sendMessage(
        question,
        attachments.enabled ? attachments.readyFiles() : [],
      )
    })
    if (accepted === false) return
    if (retrievalDepth !== undefined) setRetrievalDepth(undefined)
    if (methods.choices.length) methods.clear()
    clearDraft(draftKey, inputValue)
    clearQuote(draftKey, quote)
    if (attachments.enabled) attachments.reset()
  }
  // 回答生成期间写下的下一条：排队的内容离开输入框，回答完成后自动发出
  const queueDraft = (text: string) => {
    queue.add(withQuote(quote, text.trim()), retrievalDepth)
    setRetrievalDepth(undefined)
    clearDraft(draftKey, text)
    clearQuote(draftKey, quote)
  }
  // 取回一条排队的消息时，输入框里已有的内容接在它后面，两边都不丢
  const editQueued = (id: string) => {
    const message = queue.take(id)
    if (message) {
      setRetrievalDepth(
        queue.items.find((item) => item.id === id)?.retrievalDepth,
      )
      reopenMessage(message)
    }
  }
  const handleSend = () => {
    if (methods.choices.length) methods.review()
    else submit()
  }

  return (
    <OpenImageComposer.Provider
      value={isSendPending || isLoadingHistory ? null : setImageDraft}
    >
      <HomeMethodsContext.Provider value={methods}>
        <HomeAttachmentsContext.Provider value={attachments}>
          <div ref={setDropTarget} className="flex h-full flex-col bg-surface">
            {attachments.dragging && <HomeDropOverlay />}
            {showWelcome ? (
              <WelcomeSection
                composerRef={welcomeComposer}
                inputValue={inputValue}
                onInputChange={setInputValue}
                quote={quote}
                onQuoteChange={setQuote}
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
                quote={quote}
                onQuoteChange={setQuote}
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
                queue={queue}
                onQueue={queueDraft}
                onEditQueued={editQueued}
                scrollMemory={scrollMemory}
              />
            )}
          </div>
          {imageDraft && (
            <ImageComposer
              initialPrompt={inputValue}
              draft={imageDraft}
              sendImage={sendImage}
              onClose={() => setImageDraft(null)}
              onSent={(session) => clearDraft(session ?? draftKey, inputValue)}
            />
          )}
        </HomeAttachmentsContext.Provider>
        {methods.panel && (
          <HomeMethodPanel key={methods.scope} desk={methods} submit={submit} />
        )}
      </HomeMethodsContext.Provider>
    </OpenImageComposer.Provider>
  )
}

export default HomePage
