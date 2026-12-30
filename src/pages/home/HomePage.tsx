/**
 * 首页组件
 *
 * 功能：
 * - 欢迎界面：问候语、输入框、起步卡片、继续工作
 * - 对话界面：消息列表、输入框、工具栏；首条消息发出后输入框从居中滑到底部
 * - 支持 @技能 和 @应用
 * - 应用历史对话：打开哪一个看地址，刷新、前进和后退都回到原处
 * - 模型/MCP 对话：附件、MCP 调用选项、本次访问内的对话列表
 */

import {
  DepthPreference,
  hasKnowledgeSearch,
  requestedDepth,
  useDepthPreference,
} from '@/lib/chat/retrieval-depth'
import { OpenImageComposer } from '@/pages/home/utils/chat-images'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import {
  ConversationSkeleton,
  ConversationUnavailable,
} from '@/components/patterns/chat/conversation-states'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { ROUTES } from '@/constants'
import { useNewChat } from '@/hooks/use-home-conversation'
import { useIsLeaving } from '@/hooks/use-is-leaving'
import {
  rememberHomeApp,
  rememberHomePlace,
} from '@/lib/chat-runs/home-activity'
import { conversationPath } from '@/lib/conversation-address'
import { whenSettled } from '@/lib/idle'
import { useAuthStore } from '@/stores/auth'
import { useHomeStore } from '@/stores/home'
import { DocumentScopeContext } from '@/lib/chat/document-scope'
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
import { useHomeDocuments } from './hooks/use-home-documents'
import { useHomeDrafts } from './hooks/use-home-drafts'
import { useHomeQuestion } from './hooks/use-home-question'
import { createdConversation } from './hooks/use-home-scope'
import { useHomeSelection } from './hooks/use-home-selection'
import { NEW_CONVERSATION_DRAFT, useHomeSession } from './session/home-session'

// The conversation view (answer rendering, citations, the workspace panels)
// is the larger half of Home, and the welcome screen needs none of it. It is
// fetched as soon as the welcome screen is idle, so a first message finds it
// ready and the composer starts moving at once, with no placeholder between.
// A conversation opened by its address shows its outline until then.
const ChatSection = lazyPanel(
  async () => ({
    default: (await import('./components/ChatSection')).ChatSection,
  }),
  <ConversationSkeleton />,
)

const HomeMethodPanel = lazyPanel(async () => ({
  default: (await import('./components/home-methods')).HomeMethodPanel,
}))
const ImageComposer = lazyPanel(async () => ({
  default: (await import('./components/chat-image-composer')).ChatImageComposer,
}))

const focusWelcomeComposer = () =>
  requestAnimationFrame(() =>
    document
      .querySelector<HTMLElement>('[data-home-composer] textarea')
      ?.focus(),
  )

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

  const navigate = useNavigate()
  const goToNewChat = useNewChat()
  const visit = useLocation()
  const isLeaving = useIsLeaving()
  const {
    thinkingMode,
    setThinkingMode,
    retrievalDepth: depth,
    setRetrievalDepth,
  } = useHomeStore()

  // 打开的会话由地址决定；新会话用什么来回答，由输入框里的选择决定
  const selection = useHomeSelection()
  const canSearch = hasKnowledgeSearch(selection.app)
  const preference = useDepthPreference(canSearch ? selection.app : null)
  const retrievalDepth = requestedDepth(
    canSearch,
    selection.app?.prompt_config?.reasoning,
    depth,
    preference?.value,
  )
  const { appId, mcpIds: selectedMCPIds, modelId: selectedModelId } = selection

  // 草稿与请求都按身份隔离；草稿另按会话区分，只留在内存中
  const identity = `${user?.id ?? ''}:${user?.tenant_id ?? ''}`
  const session = useHomeSession(identity)
  const created = selection.conversationId
    ? null
    : createdConversation(session, visit, identity, appId)
  const conversationId = selection.conversationId ?? created
  const draftKey = conversationId ?? NEW_CONVERSATION_DRAFT
  const {
    draft: inputValue,
    setDraft: setInputValue,
    clearDraft,
    quote,
    setQuote,
    clearQuote,
    reopenMessage,
  } = useHomeDrafts(identity, draftKey)

  const documents = useHomeDocuments(
    identity,
    draftKey,
    canSearch ? selection.app : undefined,
  )
  const docIds = documents?.docIds

  // Someone who starts typing is about to need the conversation view. On a
  // slow connection that can be long before the page has settled.
  const drafting = inputValue !== ''
  useEffect(() => {
    if (drafting) void ChatSection.preload()
  }, [drafting])

  // 新会话拿到服务端 id 后换成自己的地址，页面不重新挂载，回答不中断
  useEffect(() => {
    if (created && appId && !isLeaving)
      navigate(conversationPath(ROUTES.HOME, appId, created), {
        replace: true,
      })
  }, [created, appId, isLeaving, navigate])
  // 这时页面可能已经离开，导航里的首页入口要能回到它
  const rememberCreated = useCallback(
    (id: string) => {
      if (appId) rememberHomePlace(conversationPath(ROUTES.HOME, appId, id))
    },
    [appId],
  )

  // 对话逻辑
  const {
    transcript,
    threadId,
    historyFailure,
    retryHistory,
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
    queue,
    scrollMemory,
  } = useHomeChat({
    selectedMCPIds,
    selectedMCPServers: selection.mcpServers,
    selectedModelId,
    selectedApp: selection.app,
    appId,
    selectedConversationId: conversationId,
    visit,
    identity,
    onNewChat: focusWelcomeComposer,
    onConversationIdChange: rememberCreated,
  })
  // A conversation of this visit has no address of its own. Its history entry
  // stands for it, so Back leaves it for what was open before.
  const openLocalThread = useCallback(
    (thread: string) => navigate(ROUTES.HOME, { state: { thread } }),
    [navigate],
  )

  // 模型/MCP 回合的附件；应用对话没有附件合同
  // 拖入文件的范围是整个首页；元素放在 state 里，监听随它挂载
  const [dropTarget, setDropTarget] = useState<HTMLDivElement | null>(null)
  const attachments = useHomeAttachments(!appId, dropTarget)

  // 打不开的会话只说明原因，并给出下一步
  const failure = selection.isBroken
    ? 'missing'
    : (historyFailure ?? (isLoadingHistory ? null : selection.appFailure))
  const { pathname } = visit
  const place = failure === 'missing' ? ROUTES.HOME : pathname
  useEffect(() => rememberHomePlace(place), [place])
  useEffect(() => rememberHomeApp(selection.app), [selection.app])

  // 地址先变，内容后到：这之间不把上一个会话显示在新地址下
  const isOpening =
    isLoadingHistory ||
    (!!conversationId && conversationId !== currentConversationId)

  // 是否显示欢迎界面；地址指向一个会话时从不显示
  const isEmpty = useTranscript(transcript, (state) => state.ids.length === 0)
  const showWelcome =
    isEmpty && !isStreaming && !isLoadingHistory && !conversationId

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
    conversationId,
    app: selection.app,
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
      !!appId ||
      !!selectedMCPIds.length ||
      !!attachments.files.length ||
      isSendPending ||
      isOpening,
  })
  const submit = () => {
    if (attachments.enabled && (attachments.uploading || attachments.hasError))
      return
    if (methods.choices.length && methods.blocked) return
    const question = withQuote(quote, inputValue)
    const accepted = sendFromWelcome(() => {
      if (methods.choices.length)
        return sendMessage(question, [], { methods: methods.choices })
      if (appId)
        return sendMessage(question, [], {
          thinkingMode,
          retrievalDepth,
          docIds,
        })
      return sendMessage(
        question,
        attachments.enabled ? attachments.readyFiles() : [],
      )
    })
    if (accepted === false) return
    if (thinkingMode !== undefined) setThinkingMode(undefined)
    if (depth !== undefined) setRetrievalDepth(undefined)
    if (methods.choices.length) methods.clear()
    clearDraft(draftKey, inputValue)
    clearQuote(draftKey, quote)
    if (attachments.enabled) attachments.reset()
  }
  // 回答生成期间写下的下一条：排队的内容离开输入框，回答完成后自动发出
  const queueDraft = (text: string) => {
    queue.add(withQuote(quote, text.trim()), {
      thinkingMode,
      retrievalDepth,
      docIds,
    })
    setThinkingMode(undefined)
    setRetrievalDepth(undefined)
    clearDraft(draftKey, text)
    clearQuote(draftKey, quote)
  }
  // 取回一条排队的消息时，输入框里已有的内容接在它后面，两边都不丢
  const editQueued = (id: string) => {
    const message = queue.take(id)
    if (message) {
      setThinkingMode(message.options.thinkingMode)
      setRetrievalDepth(message.options.retrievalDepth ?? null)
      documents?.setDocIds(message.options.docIds ?? [])
      reopenMessage(message.text)
    }
  }
  const handleSend = () => {
    if (methods.choices.length) methods.review()
    else submit()
  }

  const content = (
    <OpenImageComposer.Provider
      value={isSendPending || isOpening ? null : setImageDraft}
    >
      <HomeMethodsContext.Provider value={methods}>
        <HomeAttachmentsContext.Provider value={attachments}>
          <div ref={setDropTarget} className="flex h-full flex-col bg-surface">
            {attachments.dragging && <HomeDropOverlay />}
            {failure ? (
              <ConversationUnavailable
                failure={failure}
                onRetry={() => {
                  retryHistory()
                  if (selection.appFailure) void selection.readApp()
                }}
                onNewChat={() => goToNewChat()}
              />
            ) : showWelcome ? (
              <WelcomeSection
                composerRef={welcomeComposer}
                inputValue={inputValue}
                onInputChange={setInputValue}
                quote={quote}
                onQuoteChange={setQuote}
                onSend={handleSend}
                isSendPending={isSendPending}
                localThreads={appId ? [] : localThreads}
                onOpenLocalThread={openLocalThread}
              />
            ) : (
              <ChatSection
                threadId={threadId}
                onReload={retryHistory}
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
                isLoadingHistory={isOpening}
                isSendPending={isSendPending}
                composerOrigin={dockFrom}
                localThreads={appId ? [] : localThreads}
                onOpenLocalThread={openLocalThread}
                onNewChat={appId ? undefined : () => goToNewChat()}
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
  return (
    <DepthPreference value={preference}>
      <DocumentScopeContext value={documents}>{content}</DocumentScopeContext>
    </DepthPreference>
  )
}

export default HomePage
