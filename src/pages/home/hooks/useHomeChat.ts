import {
  appendImageTurn,
  type SendImage,
  type ImageDraft,
} from '@/pages/home/utils/chat-images'
import { v4 as uuidv4 } from 'uuid'
import { useHomeRetry, type HomeSendOptions } from './use-home-retry'
import { modelIdentityPayload } from '@/lib/model-identity'
import { useQueryClient } from '@tanstack/react-query'
import { llmKeys } from '@/hooks/use-llm-request'
/**
 * 首页对话逻辑 Hook
 * 管理消息发送、流式响应、SSE 连接等
 *
 * 支持两种模式：
 * 1. MCP 模式：没有选择应用时，使用 MCP 聊天服务
 * 2. 应用模式：选择了应用时，使用应用的 completion API（与探索页面一致）
 *
 * 请求归属：每次发送持有自己的请求对象，只有仍是当前所有者时才能写正文、报错或
 * 复位流式状态。停止、切换会话/应用/身份与卸载都会收回归属；收回只终止本地订阅，
 * 不代表服务端任务已取消。
 *
 * 终态：只有流里的完成帧算完成。其余结束方式（停止接收、无完成帧、断网、超时、
 * 401/429/5xx、业务错误帧）作为消息状态显示，正文、引用与执行步骤保留，
 * 只用固定文案提示，不展示后端错误原文，也不自动重发。
 */
import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { prepareAutoRead } from '@/lib/auto-read'
import { toast } from '@/lib/toast'
import { useSubmitGate } from '@/hooks/use-submit-gate'
import { answerStatusTone } from '@/lib/chat/answer-status'
import type { AnswerStatusKind } from '@/pages/home/types'
import {
  answerStatusMessageKey,
  classifyAnswerError,
  resolveAnswerKind,
  settleAnswerMessage,
  timelineVerdict,
  unresolvedStreamEnd,
  withoutErrorNodes,
  type AnswerVerdict,
} from '../utils/answer-status'
import { useHomeConversation } from './use-home-conversation'
import { useHomeChatOptions } from './use-home-chat-options'
import { useHomeLocalThreads } from './use-home-local-threads'
import {
  useHomeScope,
  type HomeScopeSync,
} from '@/pages/home/hooks/use-home-scope'
import {
  createHomeTurn,
  getHomeContextResources,
  type HomeContextSelection,
  type HomeTurnFile,
} from '@/pages/home/utils/home-context'

interface UseHomeChatOptions extends HomeContextSelection {
  selectedConversationId?: string | null
  /** 当前用户与租户；变化后旧身份的请求和历史响应都不再落地 */
  identity?: string
  onConversationIdChange?: (conversationId: string | null) => void
}

/** 流式帧的写入：立即生效，随下一帧显示 */
const STREAMED = { defer: true } as const

/** 一次发送对首页流式状态的所有权 */
interface HomeChatRequest {
  readonly controller: AbortController
  /** 占位助手消息创建后记录，之后只更新这条消息 */
  assistantMessageId: string | null
  /** 流里已得出的结论（完成或业务失败），此后的帧、停止与断开都不改判 */
  verdict: AnswerVerdict
}

export const useHomeChat = ({
  selectedMCPIds,
  selectedMCPServers,
  selectedModelId,
  selectedApp,
  selectedConversationId,
  identity = '',
  onConversationIdChange,
}: UseHomeChatOptions) => {
  const queryClient = useQueryClient()
  const { t } = useTranslation()
  const {
    transcript,
    messagesRef,
    updateMessages,
    conversationId: currentConversationId,
    conversationIdRef,
    isLoadingHistory,
    isLoadingHistoryRef,
    load: loadHistory,
    create: createConversation,
    reset: resetHistory,
  } = useHomeConversation()
  const [imageDraft, setImageDraft] = useState<ImageDraft | null>(null)
  const resetConversation = useCallback(() => {
    setImageDraft(null)
    resetHistory()
  }, [resetHistory])
  const [isStreaming, setIsStreaming] = useState(false)

  // 当前持有流式状态的请求；为 null 时没有任何请求可以写入
  const requestRef = useRef<HomeChatRequest | null>(null)
  const localThreadId = useRef(uuidv4())

  // 是否是应用对话模式
  const isAppMode = !!selectedApp
  const selectedAppId = selectedApp?.id
  // 会话详情按应用读取；没有选中应用时没有可载入的历史
  const loadAppHistory = useCallback(
    async (id: string) => {
      if (selectedAppId) await loadHistory(selectedAppId, id)
    },
    [loadHistory, selectedAppId],
  )

  // 会话所属范围（身份 + 应用）与已同步的选中会话
  const syncedRef = useRef<HomeScopeSync | null>(null)

  // 收回当前请求的归属：只终止本地订阅，保留已生成内容，不代表服务端已取消
  const detachRequest = useCallback(() => {
    const request = requestRef.current
    if (!request) return
    requestRef.current = null
    request.controller.abort()
    setIsStreaming(false)
    const { assistantMessageId } = request
    if (assistantMessageId) {
      updateMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMessageId && msg.isStreaming
            ? { ...msg, isStreaming: false }
            : msg,
        ),
      )
    }
  }, [updateMessages])
  const { scopeKey, authEpoch } = useHomeScope({
    identity,
    appId: selectedApp?.id,
    selectedConversationId,
    syncedRef,
    localThreadIdRef: localThreadId,
    detachRequest,
    resetConversation,
    loadHistory: loadAppHistory,
  })

  // 接纳闸门保证同一时间只有一次发送；新请求接管前先收回残留的旧归属
  const claimRequest = useCallback((): HomeChatRequest => {
    detachRequest()
    const request = {
      controller: new AbortController(),
      assistantMessageId: null,
      verdict: null,
    }
    requestRef.current = request
    return request
  }, [detachRequest])

  // 结束一次回答：消息上写入结束原因并保留已收到的内容；除停止外都用固定文案提示
  const settleAnswer = useCallback(
    (request: HomeChatRequest, kind: AnswerStatusKind | null) => {
      const { assistantMessageId } = request
      if (assistantMessageId) {
        updateMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMessageId
              ? settleAnswerMessage(msg, kind)
              : msg,
          ),
        )
      }
      if (!kind) return
      // 提示级别按共享终态合同：停止不弹提示，结果未确认为警告，其余为错误
      const tone = answerStatusTone(kind)
      if (tone === 'neutral') return
      if (tone === 'warning') {
        toast.warning(t(answerStatusMessageKey(kind)))
        return
      }
      // 还没有消息可挂（创建会话失败）时，笼统的失败按创建失败提示
      toast.error(
        t(
          !assistantMessageId && kind === 'failed'
            ? 'home.history.createFailed'
            : answerStatusMessageKey(kind),
        ),
      )
    },
    [updateMessages, t],
  )

  // 停止：只终止本地接收并保留已收到的内容，不代表服务端已取消
  const stopStreaming = useCallback(() => {
    const request = requestRef.current
    if (request)
      settleAnswer(request, resolveAnswerKind(request.verdict, 'stopped'))
    detachRequest()
  }, [settleAnswer, detachRequest])

  // 卸载时同样收回归属并作废待定历史；StrictMode 重新挂载时会重新同步
  useEffect(
    () => () => {
      syncedRef.current = null
      detachRequest()
      resetConversation()
    },
    [detachRequest, resetConversation],
  )

  // 发送消息 - 应用模式（参考探索页面的实现方式）
  // 核心思路：在流式开始时先添加空的 AI 消息，然后在流式过程中直接更新这条消息
  // 这样就不会出现重复渲染的问题
  const sendAppMessage = useCallback(
    async (inputValue: string, regenerate = false) => {
      if (!inputValue.trim() || !selectedApp) return

      const voice = selectedApp.prompt_config?.tts && prepareAutoRead()
      const owner = claimRequest()
      const ownsRequest = () => requestRef.current === owner
      const { signal } = owner.controller
      const userMessageContent = inputValue.trim()
      const resources = getHomeContextResources({
        modelProviders: queryClient.getQueryData(llmKeys.myLLMs()),
        selectedApp,
        selectedModelId,
        selectedMCPIds,
        selectedMCPServers,
      })

      try {
        // 发送时捕获目标会话；选中会话未载入时 sendMessage 已拒绝
        let conversationId = conversationIdRef.current
        let currentMessages = messagesRef.current

        if (!conversationId) {
          // 新会话：创建并载入开场白，期间被新的选择取代则放弃本次发送
          const created = await createConversation(
            selectedApp.id,
            userMessageContent.slice(0, 50) +
              (userMessageContent.length > 50 ? '...' : ''),
          )
          if (!created || !ownsRequest()) return
          conversationId = created.id
          currentMessages = created.messages
          // 先登记为已同步，选中项随后变化时 effect 能认出这是本次发送建的会话
          syncedRef.current = { scope: scopeKey, target: created.id }
          onConversationIdChange?.(created.id)
        }

        const { userMessage, assistantMessage: aiMessage } = createHomeTurn({
          content: userMessageContent,
          scope: { identity, threadId: conversationId },
          resources,
        })
        const aiMessageId = aiMessage.id
        owner.assistantMessageId = aiMessageId

        // 添加用户消息和空的 AI 消息
        updateMessages([
          ...currentMessages,
          userMessage,
          { ...aiMessage, turn: { id: userMessage.id } },
        ])
        setIsStreaming(true)

        // 构建请求参数（只包含到用户消息，不包含空的 AI 消息）
        const requestMessages = [...currentMessages, userMessage].map(
          (msg) => ({
            role: msg.role,
            content: msg.content,
            // The server keys each reply's references by the original question ID.
            ...(msg.role === 'user' ? { id: msg.id } : {}),
            ...modelIdentityPayload(msg.modelIdentity),
          }),
        )

        const { streamAppAnswer } = await import('../utils/app-answer-stream')
        if (!ownsRequest() || signal.aborted) return
        const end = await streamAppAnswer({
          request: {
            chat_id: selectedApp.id,
            session_id: conversationId,
            messages: requestMessages,
            ...(regenerate ? { regenerate } : {}),
            quote: true,
          },
          signal,
          messageId: aiMessageId,
          onFrame: (verdict, update) => {
            if (!ownsRequest() || owner.verdict) return
            owner.verdict = verdict
            if (update) updateMessages(update, STREAMED)
          },
        })
        if (!ownsRequest()) return
        const kind = resolveAnswerKind(owner.verdict, unresolvedStreamEnd(end))
        settleAnswer(owner, kind)
        if (voice && !kind) void voice.read(aiMessageId)
      } catch (error) {
        // 已失去归属的请求不再报错，也不改写其他目标的消息
        if (!ownsRequest()) return
        // 正文与引用保留，错误只作为分类状态显示
        settleAnswer(
          owner,
          resolveAnswerKind(owner.verdict, classifyAnswerError(error)),
        )
      } finally {
        // 只有仍持有归属的请求才复位，不能清掉新请求的状态
        if (ownsRequest()) {
          requestRef.current = null
          setIsStreaming(false)
        }
      }
    },
    [
      selectedApp,
      selectedModelId,
      selectedMCPIds,
      selectedMCPServers,
      queryClient,
      identity,
      scopeKey,
      onConversationIdChange,
      claimRequest,
      settleAnswer,
      createConversation,
      conversationIdRef,
      messagesRef,
      updateMessages,
    ],
  )

  // 发送消息 - MCP 模式
  const sendMCPMessage = useCallback(
    async (
      inputValue: string,
      files: readonly HomeTurnFile[],
      methods?: HomeSendOptions['methods'],
    ) => {
      const owner = claimRequest()
      const ownsRequest = () => requestRef.current === owner

      const { userMessage, assistantMessage } = createHomeTurn({
        content: inputValue,
        scope: { identity, threadId: localThreadId.current },
        resources: getHomeContextResources({
          modelProviders: queryClient.getQueryData(llmKeys.myLLMs()),
          selectedModelId,
          selectedMCPIds,
          selectedMCPServers,
          files,
        }),
      })
      const assistantMessageId = assistantMessage.id
      owner.assistantMessageId = assistantMessageId

      const history = messagesRef.current
      if (methods?.length) userMessage.methods = methods

      updateMessages((prev) => [...prev, userMessage, assistantMessage])
      setIsStreaming(true)

      try {
        // Freeze preferences before loading the skill-aware request builder and stream together.
        const settings = useHomeChatOptions.getState()
        const { homeRequest, streamMCPAgentChat } =
          await import('../utils/home-request')
        if (!ownsRequest() || owner.controller.signal.aborted) return
        const request = homeRequest(
          {
            selectedModelId,
            selectedMCPIds,
            history,
            userMessage,
            files,
            choices: methods,
          },
          settings,
        )
        const end = await streamMCPAgentChat({
          request,
          signal: owner.controller.signal,
          onMethods: (methodReceipt) => {
            if (!ownsRequest()) return
            updateMessages((prev) =>
              prev.map((msg) =>
                msg.id === userMessage.id ? { ...msg, methodReceipt } : msg,
              ),
            )
          },
          onState: (timelineState) => {
            // 归属已收回或回答已有结论（完成、错误事件）后，晚到的状态一律丢弃
            if (!ownsRequest() || owner.verdict) return
            owner.verdict = timelineVerdict(timelineState)

            updateMessages(
              (prev) =>
                prev.map((msg) =>
                  msg.id === assistantMessageId
                    ? {
                        ...msg,
                        content: timelineState.answer,
                        timelineNodes: withoutErrorNodes(timelineState.nodes),
                        isStreaming: !timelineState.final,
                      }
                    : msg,
                ),
              STREAMED,
            )
          },
        })
        if (!ownsRequest()) return
        settleAnswer(
          owner,
          resolveAnswerKind(owner.verdict, unresolvedStreamEnd(end)),
        )
      } catch (error) {
        if (!ownsRequest()) return
        // 正文与已收到的执行步骤保留，错误只作为分类状态显示
        settleAnswer(
          owner,
          resolveAnswerKind(owner.verdict, classifyAnswerError(error)),
        )
      } finally {
        if (ownsRequest()) {
          requestRef.current = null
          setIsStreaming(false)
        }
      }
    },
    [
      selectedModelId,
      selectedMCPIds,
      selectedMCPServers,
      queryClient,
      identity,
      claimRequest,
      settleAnswer,
      messagesRef,
      updateMessages,
    ],
  )

  // 发送消息（根据模式选择）。接纳在本次调用内同步判定：返回 false 表示拒绝，
  // 调用方应保留草稿；会话创建、历史准备与流式期间的再次提交都会被拒绝。
  // 附件 id 只随模型/MCP 回合发送
  const { isPending: isSendPending, run: runSend } = useSubmitGate()
  // Share the synchronous send gate with text, including session creation.
  // An image request never passes through chat completion or a connector.
  const sendImage: SendImage = (prompt, generate) => {
    if (!prompt.trim() || isLoadingHistoryRef.current) return false
    if (
      selectedAppId &&
      selectedConversationId &&
      selectedConversationId !== conversationIdRef.current
    ) {
      void loadAppHistory(selectedConversationId)
      return false
    }
    return runSend(async () => {
      const owner = claimRequest()
      try {
        let session = conversationIdRef.current
        if (selectedAppId && !session) {
          const created = await createConversation(
            selectedAppId,
            prompt.slice(0, 50),
          )
          if (!created || requestRef.current !== owner) return
          session = created.id
          syncedRef.current = { scope: scopeKey, target: session }
          onConversationIdChange?.(session)
        }
        const batch = await generate(
          selectedAppId ? { chat_id: selectedAppId, session_id: session } : {},
          owner.controller.signal,
        )
        if (
          requestRef.current !== owner ||
          !batch ||
          batch.state !== 'succeeded' ||
          batch.source !== 'chat' ||
          batch.chat_id !== (selectedAppId ?? null) ||
          batch.session_id !== session
        )
          return
        updateMessages((previous) => appendImageTurn(previous, batch))
        setImageDraft(null)
      } finally {
        if (requestRef.current === owner) requestRef.current = null
      }
    })
  }
  const sendMessage = useCallback(
    (
      inputValue: string,
      files: readonly HomeTurnFile[] = [],
      options: HomeSendOptions = {},
    ): Promise<void> | false => {
      if (!inputValue.trim() || isLoadingHistoryRef.current) return false
      if (
        options.methods?.length &&
        (isAppMode || files.length || selectedMCPIds.length)
      )
        return false
      if (!isAppMode && !selectedModelId) {
        toast.error(t('home.input.selectModelFirst'))
        return false
      }
      // 选中会话的历史没有载入（如加载失败）时不带错误历史发送，改为重新加载
      if (
        isAppMode &&
        selectedConversationId &&
        selectedConversationId !== conversationIdRef.current
      ) {
        if (!requestRef.current) void loadAppHistory(selectedConversationId)
        return false
      }
      return runSend(() =>
        isAppMode
          ? sendAppMessage(inputValue, options.regenerate)
          : sendMCPMessage(inputValue, files, options.methods),
      )
    },
    [
      isAppMode,
      selectedMCPIds,
      selectedModelId,
      selectedConversationId,
      isLoadingHistoryRef,
      conversationIdRef,
      loadAppHistory,
      sendAppMessage,
      sendMCPMessage,
      runSend,
      t,
    ],
  )

  const attachmentScope = useMemo(
    () =>
      isAppMode ? undefined : { identity, selectedModelId, selectedMCPIds },
    [isAppMode, identity, selectedModelId, selectedMCPIds],
  )
  const retryAnswer = useHomeRetry({
    messagesRef,
    updateMessages,
    send: sendMessage,
    attachmentScope,
  })

  // 清空对话
  const clearMessages = useCallback(() => {
    detachRequest()
    resetConversation()
    localThreadId.current = uuidv4()
  }, [detachRequest, resetConversation])

  // 模型/MCP 对话不落服务端：新对话前把当前对话留到本次访问的列表里
  const localThreads = useHomeLocalThreads({
    enabled: !isAppMode,
    identity: `${identity}|${authEpoch}`,
    threadIdRef: localThreadId,
    messagesRef,
    requestRef,
    clear: clearMessages,
    show: updateMessages,
  })

  return {
    transcript,
    isStreaming,
    isLoadingHistory,
    isSendPending,
    isAppMode,
    currentConversationId,
    runSend,
    updateMessages,
    sendImage,
    imageDraft,
    setImageDraft,
    sendMessage,
    retryAnswer,
    stopStreaming,
    clearMessages,
    localThreads: localThreads.threads,
    startNewChat: localThreads.startNewChat,
    openLocalThread: localThreads.openLocalThread,
  }
}
