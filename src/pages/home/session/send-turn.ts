/**
 * 首页的三种发送，都写进会话而不是组件状态：
 * 1. 应用模式：选择了应用时，使用应用的 completion API（与探索页面一致）
 * 2. 模型/MCP 模式：没有选择应用时，使用 MCP 聊天服务
 * 3. 图片：由页面上的弹窗提交并观察，这里只负责归属和落地
 *
 * 前两种返回回答是否正常完成，排队的下一条据此决定要不要发出。
 */
import type { QueryClient } from '@tanstack/react-query'
import { llmKeys } from '@/hooks/use-llm-request'
import { prepareAutoRead } from '@/lib/auto-read'
import { docIdsPayload, type TurnOptions } from '@/lib/chat/document-scope'
import { hasKnowledgeSearch } from '@/lib/chat/retrieval-depth'
import { splitQuote } from '@/lib/chat/quoted-question'
import { savedAnswer, withoutUnanswered } from '@/lib/chat/session-turn'
import { modelIdentityPayload } from '@/lib/model-identity'
import type { ChatMessage } from '../types'
import {
  classifyAnswerError,
  resolveAnswerKind,
  timelineVerdict,
  unresolvedStreamEnd,
  withoutErrorNodes,
} from '../utils/answer-status'
import { appendImageTurn, type SendImage } from '../utils/chat-images'
import {
  createHomeTurn,
  getHomeContextResources,
  type HomeContextSelection,
  type HomeTurnFile,
} from '../utils/home-context'
import { useHomeChatOptions } from '../hooks/use-home-chat-options'
import { createConversation } from './conversation'
import { isHomeOpen, type HomeSession } from './home-session'
import { returnQuestion } from './threads'
import { claimRequest, releaseRequest, settleAnswer } from './turns'

/** 流式帧的写入：立即生效，随下一帧显示 */
const STREAMED = { defer: true } as const

/** What the model may read of the thread so far. */
const readable = (history: ChatMessage[]) =>
  withoutUnanswered(history, ({ status }) => status !== undefined)

/** What Home was set to when the question was sent. */
export interface HomeTurnScope extends HomeContextSelection {
  identity: string
  /** 身份 + 应用；新会话拿到 id 时据此登记为已打开的会话 */
  scopeKey: string
  queryClient: QueryClient
  onConversationIdChange?: (conversationId: string) => void
}

export interface HomeSendOptions extends TurnOptions {
  /** Replace the last answer: the server swaps its stored history too. */
  regenerate?: boolean
  /** Preserve the server turn identity across retries. */
  questionId?: string
  /** The thread to return to when that attempt does not complete. */
  restore?: ChatMessage[]
  /** The question was edited, so the service still holds the turn before it. */
  edited?: boolean
  methods?: ChatMessage['methods']
}

const resourcesOf = (
  { queryClient, ...selection }: HomeTurnScope,
  files?: readonly HomeTurnFile[],
) =>
  getHomeContextResources({
    ...selection,
    modelProviders: queryClient.getQueryData(llmKeys.myLLMs()),
    files,
  })

async function openConversation(
  session: HomeSession,
  scope: HomeTurnScope,
  appId: string,
  name: string,
  ownsRequest: () => boolean,
) {
  const created = await createConversation(
    session,
    scope.queryClient,
    scope.scopeKey,
    appId,
    name,
  )
  // 期间被新的选择取代则放弃本次发送
  if (!created || !ownsRequest()) return null
  scope.onConversationIdChange?.(created.id)
  return created
}

/** 在流式开始时先添加空的 AI 消息，之后直接更新这条消息，不会重复渲染 */
export async function sendAppTurn(
  session: HomeSession,
  scope: HomeTurnScope,
  text: string,
  {
    regenerate = false,
    questionId,
    restore,
    edited,
    thinkingMode,
    retrievalDepth,
    docIds,
  }: HomeSendOptions,
): Promise<boolean> {
  const { selectedApp, identity } = scope
  if (!selectedApp) return false
  const { transcript } = session
  const voice = selectedApp.prompt_config?.tts && prepareAutoRead()
  const owner = claimRequest(session, { restore, question: text })
  const ownsRequest = () => session.request === owner
  const { signal } = owner.controller
  const content = text.trim()
  const resources = resourcesOf(scope)

  try {
    // 发送时捕获目标会话；选中会话未载入时 sendMessage 已拒绝
    let { conversationId } = session.state.getState()
    let history = transcript.getMessages()

    if (!conversationId) {
      const { question } = splitQuote(content)
      const name = question.slice(0, 50) + (question.length > 50 ? '...' : '')
      const created = await openConversation(
        session,
        scope,
        selectedApp.id,
        name,
        ownsRequest,
      )
      if (!created) return false
      conversationId = created.id
      history = created.messages
    }

    const { userMessage, assistantMessage } = createHomeTurn({
      askedAgain: questionId,
      content,
      scope: { identity, threadId: conversationId },
      resources,
    })
    const canSearch = hasKnowledgeSearch(selectedApp)
    const depth = canSearch ? retrievalDepth : undefined
    userMessage.thinkingMode = thinkingMode
    userMessage.retrievalDepth = depth
    if (canSearch && docIds?.length) userMessage.docIds = docIds
    const answerId = assistantMessage.id
    owner.assistantMessageId = answerId
    if (edited) session.branched = true
    const branch = regenerate || session.branched

    transcript.setMessages([
      ...history,
      userMessage,
      { ...assistantMessage, turn: { id: userMessage.id } },
    ])
    session.state.setState({ isStreaming: true })

    // 请求只包含到用户消息，不包含空的 AI 消息
    const messages = [...readable(history), userMessage].map((message) => ({
      role: message.role,
      content: message.content,
      // The server keys each reply's references by the original question ID.
      ...(message.role === 'user'
        ? { id: message.id, ...docIdsPayload(message.docIds) }
        : {}),
      ...savedAnswer(message.turn),
      ...modelIdentityPayload(message.modelIdentity),
    }))

    const { streamAppAnswer } = await import('../utils/app-answer-stream')
    if (!ownsRequest() || signal.aborted) return false
    const end = await streamAppAnswer({
      request: {
        chat_id: selectedApp.id,
        session_id: conversationId,
        messages,
        ...(branch ? { regenerate: true } : {}),
        quote: true,
        ...(thinkingMode && { thinking: thinkingMode }),
        ...(depth === undefined ? {} : { reasoning: depth }),
      },
      signal,
      messageId: answerId,
      onFrame: (verdict, update) => {
        if (!ownsRequest() || owner.verdict) return
        owner.verdict = verdict
        if (update) transcript.setMessages(update, STREAMED)
      },
    })
    if (!ownsRequest()) return false
    const completed = settleAnswer(
      session,
      owner,
      resolveAnswerKind(owner.verdict, unresolvedStreamEnd(end)),
    )
    if (completed) session.branched = false
    if (completed && voice && isHomeOpen()) void voice.read(answerId)
    return completed
  } catch (error) {
    // 已失去归属的请求不再报错，也不改写其他目标的消息
    if (!ownsRequest()) return false
    if (!owner.assistantMessageId) returnQuestion(session, text)
    // 正文与引用保留，错误只作为分类状态显示
    return settleAnswer(
      session,
      owner,
      resolveAnswerKind(owner.verdict, classifyAnswerError(error)),
    )
  } finally {
    releaseRequest(session, owner)
  }
}

export async function sendModelTurn(
  session: HomeSession,
  scope: HomeTurnScope,
  text: string,
  files: readonly HomeTurnFile[],
  { methods, questionId, restore }: HomeSendOptions,
): Promise<boolean> {
  const { identity, selectedModelId, selectedMCPIds } = scope
  const { transcript } = session
  const owner = claimRequest(session, { restore })
  const ownsRequest = () => session.request === owner

  const { userMessage, assistantMessage } = createHomeTurn({
    askedAgain: questionId,
    content: text,
    scope: { identity, threadId: session.state.getState().threadId },
    resources: resourcesOf({ ...scope, selectedApp: null }, files),
  })
  const answerId = assistantMessage.id
  owner.assistantMessageId = answerId

  const history = transcript.getMessages()
  if (methods?.length) userMessage.methods = methods

  transcript.setMessages([...history, userMessage, assistantMessage])
  session.state.setState({ isStreaming: true })

  try {
    // Freeze preferences before loading the skill-aware request builder and stream together.
    const settings = useHomeChatOptions.getState()
    const { homeRequest, streamMCPAgentChat } =
      await import('../utils/home-request')
    if (!ownsRequest() || owner.controller.signal.aborted) return false
    const end = await streamMCPAgentChat({
      request: homeRequest(
        {
          selectedModelId,
          selectedMCPIds,
          history: readable(history),
          userMessage,
          files,
          choices: methods,
        },
        settings,
      ),
      signal: owner.controller.signal,
      onMethods: (methodReceipt) => {
        if (!ownsRequest()) return
        transcript.setMessages((prev) =>
          prev.map((message) =>
            message.id === userMessage.id
              ? { ...message, methodReceipt }
              : message,
          ),
        )
      },
      onState: (timeline) => {
        // 归属已收回或回答已有结论（完成、错误事件）后，晚到的状态一律丢弃
        if (!ownsRequest() || owner.verdict) return
        owner.verdict = timelineVerdict(timeline)
        transcript.setMessages(
          (prev) =>
            prev.map((message) =>
              message.id === answerId
                ? {
                    ...message,
                    content: timeline.answer,
                    timelineNodes: withoutErrorNodes(timeline.nodes),
                    isStreaming: !timeline.final,
                  }
                : message,
            ),
          STREAMED,
        )
      },
    })
    if (!ownsRequest()) return false
    return settleAnswer(
      session,
      owner,
      resolveAnswerKind(owner.verdict, unresolvedStreamEnd(end)),
    )
  } catch (error) {
    if (!ownsRequest()) return false
    // 正文与已收到的执行步骤保留，错误只作为分类状态显示
    return settleAnswer(
      session,
      owner,
      resolveAnswerKind(owner.verdict, classifyAnswerError(error)),
    )
  } finally {
    releaseRequest(session, owner)
  }
}

/** An image request never passes through chat completion or a connector. */
export async function sendImageTurn(
  session: HomeSession,
  scope: HomeTurnScope,
  prompt: string,
  generate: Parameters<SendImage>[1],
): Promise<void> {
  const appId = scope.selectedApp?.id
  const owner = claimRequest(session, { endsWithPage: true })
  const ownsRequest = () => session.request === owner
  try {
    let { conversationId } = session.state.getState()
    if (appId && !conversationId) {
      const created = await openConversation(
        session,
        scope,
        appId,
        prompt.slice(0, 50),
        ownsRequest,
      )
      if (!created) return
      conversationId = created.id
    }
    const batch = await generate(
      appId ? { chat_id: appId, session_id: conversationId } : {},
      owner.controller.signal,
    )
    if (
      !ownsRequest() ||
      batch?.state !== 'succeeded' ||
      batch.source !== 'chat' ||
      batch.chat_id !== (appId ?? null) ||
      batch.session_id !== conversationId
    )
      return
    session.transcript.setMessages((prev) => appendImageTurn(prev, batch))
    session.state.setState({ imageDraft: null })
  } finally {
    releaseRequest(session, owner)
  }
}
