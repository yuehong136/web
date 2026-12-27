import type { ReferenceMetadataConfig } from '@/types/reference-metadata'
import { apiClient, APIError } from './client'
import { collectListWindow, isLargeListWindow } from './list-pagination'
import { API_BASE_URL } from '@/constants'
import type { SearchApp, SearchAppListItem } from '@/types/search'
import type {
  CreateSearchRequest,
  ListSearchRequest,
  UpdateSearchRequest,
  RemoveSearchRequest,
} from '@/types'

const sdkBase = { baseURL: `${API_BASE_URL}/api` }

type SharedDetail = Pick<SearchApp, 'id' | 'name' | 'description'> & {
  search_config: Partial<
    Pick<
      SearchApp['search_config'],
      'summary' | 'related_search' | 'use_kg' | 'web_search' | 'query_mindmap'
    >
  >
}

export const searchAPI = {
  createShare: async (id: string) => {
    const result = await apiClient.post<{ search_id: string; beta: string }>(
      `/searches/${encodeURIComponent(id)}/share`,
      undefined,
      { ...sdkBase, cache: 'no-store' },
    )
    if (
      result?.search_id !== id ||
      typeof result.beta !== 'string' ||
      !result.beta.trim()
    )
      throw new APIError(502, 'INVALID_SHARE', 'Invalid share')
    return result.beta
  },

  revokeShare: async (id: string) => {
    const result = await apiClient.delete<boolean>(
      `/searches/${encodeURIComponent(id)}/share`,
      sdkBase,
    )
    if (result !== true)
      throw new APIError(502, 'INVALID_SHARE', 'Unconfirmed revocation')
  },

  sharedDetail: async (
    id: string,
    beta: string,
    signal: AbortSignal,
  ): Promise<SharedDetail> => {
    if (!id.trim() || !beta.trim())
      throw new APIError(401, 'MISSING_SHARE', 'Missing share')
    const detail = await apiClient.get<SharedDetail>('/searchbots/detail', {
      ...sdkBase,
      params: { search_id: id },
      signal,
      skipAuth: true,
      headers: { Authorization: `Bearer ${beta}` },
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    })
    if (
      detail?.id !== id ||
      typeof detail.name !== 'string' ||
      !detail.search_config
    )
      throw new APIError(502, 'INVALID_SHARE', 'Invalid share')
    return detail
  },

  // 获取搜索应用列表
  list: (
    params?: ListSearchRequest,
  ): Promise<{ search_apps: SearchAppListItem[]; total: number }> => {
    if (isLargeListWindow(params))
      return collectListWindow(
        params!,
        (page) => searchAPI.list({ ...params, ...page }),
        'search_apps',
      )
    const queryParams = new URLSearchParams()
    queryParams.set('page', (params?.page ?? 1).toString())
    queryParams.set('page_size', (params?.page_size ?? 12).toString())
    queryParams.set('orderby', params?.orderby || 'update_time')
    queryParams.set('desc', (params?.desc ?? true).toString())
    if (params?.keywords) queryParams.set('keywords', params.keywords)
    params?.owner_ids?.forEach((ownerId) =>
      queryParams.append('owner_ids', ownerId),
    )

    return apiClient.get(`/searches?${queryParams.toString()}`, sdkBase)
  },

  // 获取搜索应用详情
  detail: (searchId: string): Promise<SearchApp> =>
    apiClient.get(`/searches/${searchId}`, sdkBase),

  // 创建搜索应用
  create: (data: CreateSearchRequest): Promise<{ search_id: string }> =>
    apiClient.post('/searches', data, sdkBase),

  // 更新搜索应用
  update: (data: UpdateSearchRequest): Promise<SearchApp> => {
    const { search_id, name, description, avatar, search_config } = data
    const body = { name, description, avatar, search_config }
    return apiClient.put(`/searches/${search_id}`, body, sdkBase)
  },

  // 删除搜索应用
  remove: (searchId: RemoveSearchRequest['search_id']): Promise<boolean> =>
    apiClient.delete(`/searches/${searchId}`, sdkBase),

  // 流式问答 (返回 fetch Response 用于 SSE 处理)
  askStream: (data: {
    reference_metadata?: ReferenceMetadataConfig
    question: string
    kb_ids: string[]
    search_id: string
    signal?: AbortSignal
  }): Promise<Response> => {
    const baseURL =
      import.meta.env?.VITE_API_BASE_URL || 'http://localhost:8000'
    const token = localStorage.getItem('auth_token')
    return fetch(
      `${baseURL}/api/v1/searches/${encodeURIComponent(data.search_id)}/completions`,
      {
        method: 'POST',
        signal: data.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: JSON.stringify({
          question: data.question,
          kb_ids: data.kb_ids,
          reference_metadata: data.reference_metadata,
        }),
      },
    )
  },

  // 查询思维导图
  mindmap: (data: {
    question: string
    kb_ids: string[]
    search_id?: string
    doc_ids?: string[]
    signal?: AbortSignal
  }): Promise<unknown> =>
    apiClient.post(
      '/v1/chat/mindmap',
      {
        question: data.question,
        kb_ids: data.kb_ids,
        search_id: data.search_id,
        doc_ids: data.doc_ids,
      },
      { ...sdkBase, signal: data.signal },
    ),

  // 分享态查询思维导图（对齐 ragflow /searchbots/mindmap）
  mindmapShare: async (data: {
    question: string
    kb_ids: string[]
    search_id?: string
    signal?: AbortSignal
  }): Promise<unknown> => {
    const searchAuth =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('auth')
        : null
    const token = searchAuth?.trim()
    return apiClient.post(
      '/v1/searchbots/mindmap',
      {
        question: data.question,
        kb_ids: data.kb_ids,
        search_id: data.search_id,
      },
      {
        ...sdkBase,
        signal: data.signal,
        // Entry failures must never clear or redirect the product session.
        skipAuth: true,
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      },
    )
  },
}
