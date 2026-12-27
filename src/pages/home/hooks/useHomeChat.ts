/**
 * 首页对话逻辑 Hook
 *
 * 会话本身（消息、在途请求、搁置的对话、排队消息）在 `../session/`，页面卸载后仍在；
 * 这里把会话接到当前的选择（应用、模型、连接器、历史对话）上，并提供页面用的操作。
 */
import { useCallback, useEffect, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import type { ChatScrollMemory } from '@/hooks/chat-scroll-position'
import { useMessageQueue } from '@/lib/chat/message-queue'
import { toast } from '@/lib/toast'
import { loadConversation } from '../session/conversation'
import { enterHome, useHomeSession } from '../session/home-session'
import {
  sendAppTurn,
  sendImageTurn,
  sendModelTurn,
  type HomeSendOptions,
  type HomeTurnScope,
} from '../session/send-turn'
import {
  clearConversation,
  keepPosition,
  openThread,
  startNewThread,
} from '../session/threads'
import { runExclusive, runTurn, stopAnswer } from '../session/turns'
import type { ImageDraft, SendImage } from '../utils/chat-images'
import type { HomeContextSelection, HomeTurnFile } from '../utils/home-context'
import { useHomeRetry } from './use-home-retry'
import { useHomeScope } from './use-home-scope'

interface UseHomeChatOptions extends HomeContextSelection {
  selectedConversationId?: string | null
  /** 当前用户与租户；变化后旧身份的请求和历史响应都不再落地 */
  identity?: string
  onConversationIdChange?: (conversationId: string | null) => void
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
  const session = useHomeSession(identity)
  const {
    conversationId: currentConversationId,
    isLoadingHistory,
    isStreaming,
    isSendPending,
    imageDraft,
    threads: localThreads,
  } = useStore(session.state)
  // Messages written while an answer runs; they go out one after another.
  const queue = useMessageQueue(session.queue)
  useEffect(enterHome, [])

  // 是否是应用对话模式
  const isAppMode = !!selectedApp
  const appId = selectedApp?.id
  // 会话详情按应用读取；没有选中应用时没有可载入的历史
  const loadHistory = useCallback(
    async (id: string) => {
      if (appId) await loadConversation(session, queryClient, appId, id)
    },
    [session, queryClient, appId],
  )
  const scopeKey = useHomeScope({
    session,
    identity,
    appId,
    selectedConversationId,
    loadHistory,
  })
  const scope = useMemo<HomeTurnScope>(
    () => ({
      identity,
      scopeKey,
      queryClient,
      selectedApp,
      selectedModelId,
      selectedMCPIds,
      selectedMCPServers,
      onConversationIdChange,
    }),
    [
      identity,
      scopeKey,
      queryClient,
      selectedApp,
      selectedModelId,
      selectedMCPIds,
      selectedMCPServers,
      onConversationIdChange,
    ],
  )

  // 选中会话的历史没有载入（如加载失败）时不带错误历史发送，改为重新加载
  const awaitsHistory = useCallback(() => {
    const { conversationId, isLoadingHistory: loading } =
      session.state.getState()
    if (loading) return true
    if (!appId || !selectedConversationId) return false
    if (selectedConversationId === conversationId) return false
    if (!session.request) void loadHistory(selectedConversationId)
    return true
  }, [session, appId, selectedConversationId, loadHistory])

  // 发送消息。接纳在本次调用内同步判定：返回 false 表示拒绝，调用方应保留草稿；
  // 会话创建、历史准备与流式期间的再次提交都会被拒绝。附件 id 只随模型/MCP 回合发送
  const sendMessage = useCallback(
    (
      inputValue: string,
      files: readonly HomeTurnFile[] = [],
      options: HomeSendOptions = {},
    ): Promise<void> | false => {
      if (!inputValue.trim()) return false
      if (
        options.methods?.length &&
        (scope.selectedApp || files.length || scope.selectedMCPIds.length)
      )
        return false
      if (!scope.selectedApp && !scope.selectedModelId) {
        toast.error(t('home.input.selectModelFirst'))
        return false
      }
      if (awaitsHistory()) return false
      return runTurn(session, () =>
        scope.selectedApp
          ? sendAppTurn(session, scope, inputValue, options)
          : sendModelTurn(session, scope, inputValue, files, options),
      )
    },
    [session, scope, awaitsHistory, t],
  )
  // Queued messages go out even while another page is open, with the app and
  // model Home was last set to.
  useEffect(() => {
    session.queue.connect({
      send: (text, retrievalDepth) => sendMessage(text, [], { retrievalDepth }),
      // An image also holds the request, but no answer follows it.
      isRunning: () => session.state.getState().isStreaming,
      stop: () => stopAnswer(session),
    })
  }, [session, sendMessage])

  // Share the synchronous send gate with text, including session creation.
  const sendImage: SendImage = (prompt, generate) => {
    if (!prompt.trim() || awaitsHistory()) return false
    return runExclusive(session, () =>
      sendImageTurn(session, scope, prompt, generate),
    )
  }

  const attachmentScope = useMemo(
    () =>
      isAppMode ? undefined : { identity, selectedModelId, selectedMCPIds },
    [isAppMode, identity, selectedModelId, selectedMCPIds],
  )
  const retryAnswer = useHomeRetry({
    transcript: session.transcript,
    send: sendMessage,
    attachmentScope,
  })

  const actions = useMemo(
    () => ({
      runSend: (task: () => Promise<void>) => runExclusive(session, task),
      updateMessages: session.transcript.setMessages,
      setImageDraft: (draft: ImageDraft | null) =>
        session.state.setState({ imageDraft: draft }),
      stopStreaming: () => stopAnswer(session),
      clearMessages: () => clearConversation(session),
      /** Keeps the reader's place in the thread while Home is away. */
      scrollMemory: {
        read: () => session.position,
        write: (position) => keepPosition(session, position),
      } satisfies ChatScrollMemory,
    }),
    [session],
  )
  // 模型/MCP 对话不落服务端：新对话前把当前对话留到本次访问的列表里
  const startNewChat = useCallback(
    () => startNewThread(session, !isAppMode),
    [session, isAppMode],
  )
  const openLocalThread = useCallback(
    (id: string) => {
      if (!isAppMode) openThread(session, id)
    },
    [session, isAppMode],
  )

  return {
    transcript: session.transcript,
    isStreaming,
    isLoadingHistory,
    isSendPending,
    isAppMode,
    currentConversationId,
    imageDraft,
    localThreads,
    queue,
    sendImage,
    sendMessage,
    retryAnswer,
    startNewChat,
    openLocalThread,
    ...actions,
  }
}
