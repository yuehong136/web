import { useQuery } from '@tanstack/react-query'
import { memoryListAPI } from '@/api/memory-list'
import type { MemoryListParams, MessageListParams } from '@/types/memory'

// ============ Query Keys ============

export const memoryKeys = {
  all: ['memories'] as const,
  lists: () => [...memoryKeys.all, 'list'] as const,
  list: (params: MemoryListParams) => [...memoryKeys.lists(), params] as const,
  details: () => [...memoryKeys.all, 'detail'] as const,
  detail: (id: string) => [...memoryKeys.details(), id] as const,
  config: (id: string) => [...memoryKeys.all, 'config', id] as const,
  messages: (memoryId: string) =>
    [...memoryKeys.all, memoryId, 'messages'] as const,
  messageList: (memoryId: string, params: MessageListParams) =>
    [...memoryKeys.messages(memoryId), params] as const,
  // 独立根，刻意不挂 messages(memoryId) 前缀：消息状态/删除 mutation 失效
  // messages 前缀时不应连带重取消息原文（形状沿用原内联 key，不变）
  messageContents: (memoryId: string) => ['message-content', memoryId] as const,
  messageContent: (memoryId: string, messageId: string) =>
    [...memoryKeys.messageContents(memoryId), messageId] as const,
}

// ============ 记忆库列表 ============

/**
 * 获取记忆库列表
 */
export function useMemoryList(params?: MemoryListParams) {
  return useQuery({
    queryKey: memoryKeys.list(params || {}),
    queryFn: ({ signal }) => memoryListAPI.list(params, signal),
    staleTime: 30 * 1000, // 30 秒内不重新请求
    placeholderData: (previousData) => previousData, // 保持之前的数据，避免闪烁
  })
}

/** Selectors need the full inventory; the API splits this window into 100-row requests. */
export function useAllMemoryList() {
  return useMemoryList({ page: 1, page_size: Number.MAX_SAFE_INTEGER })
}
