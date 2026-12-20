import { API_BASE_URL } from '@/constants'
import { apiClient, APIError } from './client'
import type {
  MemoryAppendCommand,
  MemoryAppendOperation,
} from '@/types/memory-revisions'
import type { MemoryMessage, MessageContentResponse } from '@/types/memory'

type SdkEnvelope<T> = {
  retcode?: number
  retmsg?: string
  data?: T
}

function unwrapSdkEnvelope<T>(response: T | SdkEnvelope<T>): T {
  if (
    response &&
    typeof response === 'object' &&
    'data' in response &&
    ('retcode' in response || 'retmsg' in response)
  ) {
    return (response as SdkEnvelope<T>).data as T
  }
  return response as T
}

function rows(response: MemoryMessage[] | SdkEnvelope<MemoryMessage[]>) {
  const list = unwrapSdkEnvelope(response)
  if (!Array.isArray(list))
    throw new APIError(
      502,
      'INVALID_MEMORY_LIST',
      'Invalid memory message list',
    )
  return list
}

const messagePath = (memoryId: string, messageId: string | number) =>
  `/messages/${encodeURIComponent(memoryId)}:${encodeURIComponent(messageId)}`

export function createMemoryMessagesAPI(
  origin = API_BASE_URL,
  client = apiClient,
) {
  const sdkBase = { baseURL: origin + '/api' }
  return {
    /**
     * 获取最近消息列表
     * GET /api/v1/messages?memory_id=...&agent_id=...&session_id=...&limit=...
     */
    list: async (
      params: {
        memory_id: string | string[]
        agent_id?: string
        session_id?: string
        limit?: number
        message_type?: MemoryMessage['message_type']
        user_id?: string
        status?: boolean
      },
      signal?: AbortSignal,
    ): Promise<MemoryMessage[]> => {
      const queryParams = new URLSearchParams()
      const ids = Array.isArray(params.memory_id)
        ? params.memory_id
        : [params.memory_id]
      ids.forEach((id) => queryParams.append('memory_id', id))
      if (params.agent_id) queryParams.set('agent_id', params.agent_id)
      if (params.session_id) queryParams.set('session_id', params.session_id)
      if (params.limit !== undefined)
        queryParams.set('limit', params.limit.toString())
      if (params.message_type)
        queryParams.set('message_type', params.message_type)
      if (params.user_id !== undefined)
        queryParams.set('user_id', params.user_id)
      if (params.status !== undefined)
        queryParams.set('status', String(params.status))
      const response = await client.get<
        MemoryMessage[] | SdkEnvelope<MemoryMessage[]>
      >(`/messages?${queryParams.toString()}`, { ...sdkBase, signal })
      return rows(response)
    },

    /**
     * 搜索消息
     * GET /api/v1/messages/search
     */
    search: async (
      params: {
        memory_id: string[]
        query: string
        similarity_threshold?: number
        keywords_similarity_weight?: number
        top_n?: number
        agent_id?: string
        session_id?: string
      },
      signal?: AbortSignal,
    ): Promise<MemoryMessage[]> => {
      const queryParams = new URLSearchParams()
      params.memory_id.forEach((id) => queryParams.append('memory_id', id))
      queryParams.set('query', params.query)
      if (params.similarity_threshold !== undefined)
        queryParams.set(
          'similarity_threshold',
          params.similarity_threshold.toString(),
        )
      if (params.keywords_similarity_weight !== undefined)
        queryParams.set(
          'keywords_similarity_weight',
          params.keywords_similarity_weight.toString(),
        )
      if (params.top_n !== undefined)
        queryParams.set('top_n', params.top_n.toString())
      if (params.agent_id) queryParams.set('agent_id', params.agent_id)
      if (params.session_id) queryParams.set('session_id', params.session_id)
      const response = await client.get<
        MemoryMessage[] | SdkEnvelope<MemoryMessage[]>
      >(`/messages/search?${queryParams.toString()}`, { ...sdkBase, signal })
      return rows(response)
    },

    /**
     * 获取消息内容
     * GET /api/v1/messages/{memory_id}:{message_id}/content
     */
    getContent: async (
      memoryId: string,
      messageId: string | number,
    ): Promise<MessageContentResponse> => {
      const response = await client.get<
        MessageContentResponse | SdkEnvelope<MessageContentResponse>
      >(messagePath(memoryId, messageId) + '/content', sdkBase)
      return unwrapSdkEnvelope(response)
    },

    /**
     * 更新消息状态（启用/禁用）
     * PUT /api/v1/messages/{memory_id}:{message_id}
     */
    updateState: async (
      memoryId: string,
      messageId: string | number,
      status: boolean,
    ): Promise<void> => {
      const acknowledged: unknown = await client.put(
        messagePath(memoryId, messageId),
        { status },
        sdkBase,
      )
      if (acknowledged !== true)
        throw new APIError(
          502,
          'INVALID_MEMORY_UPDATE',
          'Unconfirmed memory update',
        )
    },

    /**
     * 遗忘消息（软删除）
     * DELETE /api/v1/messages/{memory_id}:{message_id}
     */
    forget: async (
      memoryId: string,
      messageId: string | number,
    ): Promise<void> => {
      const acknowledged: unknown = await client.delete(
        messagePath(memoryId, messageId),
        sdkBase,
      )
      if (acknowledged !== true)
        throw new APIError(
          502,
          'INVALID_MEMORY_FORGET',
          'Unconfirmed memory removal',
        )
    },

    /**
     * 添加消息到记忆
     * POST /api/v1/messages
     */
    add: async (
      data: Omit<MemoryAppendCommand, 'operation_id'> & {
        memory_id: string | string[]
        operation_id?: string
      },
    ) => {
      type Result = {
        operations: (MemoryAppendOperation & { memory_id: string })[]
      }
      const result = await client.post<Result | undefined>(
        '/messages',
        data,
        sdkBase,
      )
      if (data.operation_id === undefined) return
      const pending = new Set([data.memory_id].flat())
      if (
        !pending.size ||
        !Array.isArray(result?.operations) ||
        result.operations.some(
          (operation) =>
            !operation ||
            !pending.delete(operation.memory_id) ||
            operation.operation_id !== data.operation_id ||
            operation.status !== 'ready' ||
            operation.index_sync_status !== 'ready' ||
            !['submitted', 'not_required'].includes(operation.queue_state),
        ) ||
        pending.size
      ) {
        throw new APIError(
          502,
          'INVALID_MEMORY_APPEND',
          'Unconfirmed memory append',
        )
      }
      return result
    },
  }
}
