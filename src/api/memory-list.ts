import { API_BASE_URL } from '@/constants'
import type { MemoryListParams, MemoryListResponse } from '@/types/memory'
import { apiClient } from './client'
import { collectListWindow, isLargeListWindow } from './list-pagination'

/** apiClient 的 baseURL 覆盖，使请求走 /api/v1/... */
export const sdkBase = { baseURL: `${API_BASE_URL}/api` }

/** Apart from `memoryAPI`: a list to choose from needs none of its workflows. */
export const memoryListAPI = {
  list: (
    params?: MemoryListParams,
    signal?: AbortSignal,
  ): Promise<MemoryListResponse> => {
    if (isLargeListWindow(params))
      return collectListWindow<
        MemoryListResponse & { total: number },
        'memory_list'
      >(
        params!,
        async (page) => {
          const result = await memoryListAPI.list(
            { ...params, ...page },
            signal,
          )
          return { ...result, total: result.total_count }
        },
        'memory_list',
        signal,
      )
    const queryParams = new URLSearchParams()

    if (params?.page) queryParams.set('page', params.page.toString())
    if (params?.page_size)
      queryParams.set('page_size', params.page_size.toString())
    if (params?.keywords) queryParams.set('keywords', params.keywords)
    if (params?.storage_type)
      queryParams.set('storage_type', params.storage_type)

    if (params?.memory_type?.length) {
      params.memory_type.forEach((type) =>
        queryParams.append('memory_type', type),
      )
    }
    if (params?.tenant_id?.length) {
      params.tenant_id.forEach((id) => queryParams.append('tenant_id', id))
    }

    const qs = queryParams.toString()
    return apiClient.get(`/memories${qs ? `?${qs}` : ''}`, {
      ...sdkBase,
      signal,
    })
  },
}
