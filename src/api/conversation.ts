import type { SavedAnswer } from '@/lib/chat/session-turn'
import type { ModelIdentitySnapshot } from '@/lib/model-identity'
import { APIError, apiClient } from './client'
import { API_BASE_URL } from '@/constants'
import { uploadConversationAttachment } from './conversation-upload'
import type { MetadataCondition } from '../types/api'
import {
  chatConfig,
  type ChatServiceRequest,
  type UploadedFileInfo,
} from '@/config/chat'

/**
 * Application chat sessions use the RESTful `/api/v1/chats/{chat_id}/sessions`
 * and `/api/v1/chat/*` routes. The `/v1/conversation/*` routes are deprecated
 * on the backend and no longer used here, except for the search mind map,
 * whose REST replacement does not accept `doc_ids` yet.
 */
export const MAX_TRANSCRIPTION_BYTES = 20 * 1024 * 1024

const restBase = { baseURL: `${API_BASE_URL}/api` }

export type CompletionMessage = SavedAnswer & {
  /** Persisted display attribution, excluded from provider prompts by the API. */
  model_identity?: ModelIdentitySnapshot
  role: string
  content: string
  id?: string
  files?: UploadedFileInfo[]
  /** On a question: the only documents its answer may draw on. Never empty. */
  doc_ids?: string[]
}

export interface DialogConversationSummary {
  readonly id: string
  readonly name?: string
  readonly title?: string
  readonly update_time: number
  readonly update_date?: string
  readonly message_count?: number
}

/** Sessions asked for at once: enough to fill the sidebar of a usual window. */
export const CONVERSATION_PAGE_SIZE = 40

export interface ConversationPage {
  readonly sessions: DialogConversationSummary[]
  /** The endpoint reports no total: a full page may have another behind it. */
  readonly hasMore: boolean
}

/** One stored message; the reply of a turn shares the id of its question. */
export interface ConversationSessionMessage {
  id?: string
  role?: string
  content?: string
  model_identity?: unknown
  files?: UploadedFileInfo[]
  reference?: { chunks?: unknown[] }
  doc_ids?: unknown
  [key: string]: unknown
}

export interface ConversationSession {
  id: string
  chat_id?: string
  name?: string
  messages: ConversationSessionMessage[]
  /** One reference group per assistant reply after the opening message. */
  reference: unknown[]
  avatar?: string
  update_time?: number
  update_date?: string
}

/** Per-question search depth. Zero disables deeper retrieval, omission inherits the app. */
export type RetrievalDepth = 0 | 1 | 2 | 3 | 4

// Omission follows the app. An explicit default resets a saved preference.
export type ThinkingMode = 'enabled' | 'disabled' | 'default'

export interface CompletionRequest {
  chat_id: string
  session_id: string
  /** Local history ending with the new user message. */
  messages: CompletionMessage[]
  /**
   * Replace the stored history with `messages` (regenerating an answer).
   * Otherwise only the new user message is sent and the server appends it to
   * the history it already holds, keeping stored ids and references.
   */
  regenerate?: boolean
  quote?: boolean
  doc_ids?: string // 文档 ID 列表，逗号分隔
  filter_condition?: string
  metadata_condition?: MetadataCondition
  reasoning?: RetrievalDepth | boolean
  thinking?: ThinkingMode
  internet?: boolean // 联网搜索开关，应用需配置 Tavily
  audio_output?: 'configured' | 'none'
}

/** The caller owns one temporary history. A stored session cannot be supplied. */
export interface ComparisonRequest extends Pick<
  CompletionRequest,
  | 'chat_id'
  | 'messages'
  | 'thinking'
  | 'reasoning'
  | 'internet'
  | 'quote'
  | 'metadata_condition'
> {
  llm_id: string
  temperature?: number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const sessionsPath = (chatId: string) =>
  `/chats/${encodeURIComponent(chatId)}/sessions`

const toSession = (value: unknown): ConversationSession => {
  const record = isRecord(value) ? value : {}
  return {
    ...record,
    id: typeof record.id === 'string' ? record.id : '',
    messages: Array.isArray(record.messages)
      ? (record.messages as ConversationSessionMessage[])
      : [],
    reference: Array.isArray(record.reference) ? record.reference : [],
  }
}

export const toConversationSummary = (
  value: unknown,
): DialogConversationSummary => {
  const session = toSession(value)
  return {
    id: session.id,
    name: session.name,
    update_time: Number(session.update_time) || 0,
    update_date: session.update_date,
    message_count: session.messages.length,
  }
}

/**
 * The branch history for a regenerate request. The server keeps a reply's
 * stored references only when the reply carries its turn id, which is the id
 * of the question it answers.
 */
const toBranchHistory = (messages: CompletionMessage[]) => {
  let turnId: string | undefined
  return messages.map(({ id, ...message }) => {
    if (message.role === 'user') {
      turnId = id?.trim() || undefined
      return turnId ? { ...message, id: turnId } : message
    }
    return message.role === 'assistant' && turnId
      ? { ...message, id: turnId }
      : message
  })
}

const completionStream = (
  body: Record<string, unknown>,
  signal?: AbortSignal,
) =>
  apiClient.post<Response>(
    '/chat/completions',
    {
      quote: false,
      filter_condition: '',
      audio_output: 'none',
      ...body,
      stream: true,
    },
    {
      ...restBase,
      signal,
      headers: { Accept: 'text/event-stream' },
      readResponse: async (response) => response,
    },
  )

export const conversationAPI = {
  /**
   * One page of an app's sessions, most recently updated first: the order the
   * lists show and group by, so the first page is always the newest sessions.
   * The server accepts 1–100 sessions per page and matches an exact `name`.
   */
  getConversationPage: async (
    dialogId: string,
    {
      page = 1,
      pageSize = CONVERSATION_PAGE_SIZE,
      signal,
    }: { page?: number; pageSize?: number; signal?: AbortSignal } = {},
  ): Promise<ConversationPage> => {
    if (!dialogId) {
      throw new Error('dialog_id is required')
    }
    const response = await apiClient.get<unknown>(sessionsPath(dialogId), {
      ...restBase,
      signal,
      params: { page, page_size: pageSize, orderby: 'update_time', desc: true },
    })
    const sessions = Array.isArray(response) ? response : []
    return {
      sessions: sessions.map(toConversationSummary),
      hasMore: sessions.length >= pageSize,
    }
  },

  // 会话详情：消息与每条回答的引用
  getConversationDetail: async (
    dialogId: string,
    conversationId: string,
  ): Promise<ConversationSession> =>
    toSession(
      await apiClient.get<unknown>(
        `${sessionsPath(dialogId)}/${encodeURIComponent(conversationId)}`,
        restBase,
      ),
    ),

  // 新建会话；服务端写入应用的开场白
  createConversation: async (
    dialogId: string,
    name: string,
  ): Promise<ConversationSession> =>
    toSession(
      await apiClient.post<unknown>(sessionsPath(dialogId), { name }, restBase),
    ),

  renameConversation: async (
    dialogId: string,
    conversationId: string,
    name: string,
  ): Promise<ConversationSession> =>
    toSession(
      await apiClient.patch<unknown>(
        `${sessionsPath(dialogId)}/${encodeURIComponent(conversationId)}`,
        { name },
        restBase,
      ),
    ),

  removeConversations: (
    dialogId: string,
    conversationIds: string[],
  ): Promise<unknown> =>
    apiClient.delete(sessionsPath(dialogId), {
      ...restBase,
      body: JSON.stringify({ ids: conversationIds }),
    }),

  // Keep authenticated transport in the domain; callers own the SSE reader.
  chatServiceStream: (
    data: ChatServiceRequest,
    options: { signal: AbortSignal },
  ): Promise<Response> =>
    apiClient.post<Response>(`/v1${chatConfig.apiEndpoint}`, data, {
      signal: options.signal,
      headers: { Accept: 'text/event-stream' },
      readResponse: async (response) => response,
    }),

  // 应用对话的流式回答
  completion: (
    { messages, regenerate = false, ...data }: CompletionRequest,
    options?: { signal?: AbortSignal },
  ): Promise<Response> =>
    completionStream(
      {
        ...data,
        messages: regenerate ? toBranchHistory(messages) : messages.slice(-1),
        ...(regenerate ? { pass_all_history_messages: true } : {}),
      },
      options?.signal,
    ),

  comparison: (
    request: ComparisonRequest,
    { signal }: { signal: AbortSignal },
  ) =>
    completionStream(
      {
        chat_id: request.chat_id,
        llm_id: request.llm_id,
        messages: toBranchHistory(request.messages),
        store_history_messages: false,
        temperature: request.temperature,
        thinking: request.thinking,
        quote: request.quote ?? false,
        reasoning: request.reasoning,
        internet: request.internet,
        metadata_condition: request.metadata_condition,
      },
      signal,
    ),

  /** Recordings go directly to the authenticated speech model, never the attachment library. */
  transcribeAudio: async (
    file: File,
    options?: { signal?: AbortSignal },
  ): Promise<string> => {
    if (!file.size || file.size > MAX_TRANSCRIPTION_BYTES) {
      throw new APIError(400, 'INVALID_RECORDING', 'Invalid recording size')
    }
    const result = await apiClient.upload<unknown>(
      '/chat/audio/transcription',
      file,
      { stream: 'false' },
      {
        ...restBase,
        signal: options?.signal,
        responseContract: 'rest200',
        timeout: 120_000,
      },
    )
    if (
      !result ||
      typeof result !== 'object' ||
      !('text' in result) ||
      typeof result.text !== 'string' ||
      !result.text.trim()
    ) {
      throw new APIError(
        200,
        'INVALID_TRANSCRIPT',
        'Unexpected transcription response',
      )
    }
    return result.text.trim()
  },

  // 文本转语音 - 流式版本（用于实时播放）
  textToSpeechStream: (
    text: string,
    options?: { signal?: AbortSignal },
  ): Promise<Response> =>
    apiClient.post<Response>(
      '/chat/audio/speech',
      { text },
      {
        ...restBase,
        signal: options?.signal,
        headers: { Accept: 'audio/mpeg' },
        readResponse: async (response) => response,
      },
    ),

  // 生成相关问题
  generateRelatedQuestions: async (data: {
    question: string
    search_id?: string
  }): Promise<string[]> => {
    const questions = await apiClient.post<unknown>(
      '/chat/recommendation',
      data,
      {
        ...restBase,
        responseContract: 'rest200',
      },
    )
    if (
      !Array.isArray(questions) ||
      questions.some((item) => typeof item !== 'string')
    ) {
      throw new APIError(
        200,
        'INVALID_RECOMMENDATION_RESPONSE',
        'Unexpected recommendation response',
      )
    }
    return questions
  },

  // ============================================================================
  // 文件上传相关接口
  // ============================================================================

  /** 上传运行时附件元数据，不关联会话，也不执行聊天解析。 */
  uploadInfo: uploadConversationAttachment,
}
