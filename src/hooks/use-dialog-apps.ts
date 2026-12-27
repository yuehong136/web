import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  keepPreviousData,
} from '@tanstack/react-query'
import { useState, useCallback } from 'react'
import {
  dialogAPI,
  type DialogListParams,
  type DialogListResponse,
} from '@/api/dialog'
import { toast } from '@/lib/toast'
import i18n from '@/locales/i18n'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import type { DialogApp } from '../types/api'
import { useDebouncedValue } from './useDebouncedValue'

// dialogApps 域 query key 工厂（形状复刻原中央 queryKeys.dialogApps，逐元素不变）
export const dialogKeys = {
  all: ['dialogApps'] as const,
  lists: () => [...dialogKeys.all, 'list'] as const,
  // 支持分页和搜索参数
  list: (params?: DialogListParams) =>
    [...dialogKeys.lists(), params ?? {}] as const,
  details: () => [...dialogKeys.all, 'detail'] as const,
  detail: (id: string) => [...dialogKeys.details(), id] as const,
}

/** How many apps the pickers and Home ask for at once. */
export const DIALOG_APPS_PAGE_SIZE = 100

/**
 * One page of the app list. The list hook and the route loaders that start
 * the request ahead of the page build it here, so they share one cache entry.
 */
export const dialogListQueryOptions = (params: {
  keywords: string
  page: number
  page_size: number
  owner_ids?: string[]
}) =>
  queryOptions({
    queryKey: dialogKeys.list(params),
    queryFn: (): Promise<DialogListResponse> => dialogAPI.list(params),
    // Opening the list asks again; these few seconds only keep the page from
    // repeating the request its route loader, or a hover on its link, just made.
    staleTime: 10 * 1000,
  })

// 分页参数类型
interface PaginationState {
  current: number
  pageSize: number
}

// 获取对话应用列表（带分页和搜索，与 ragflow 保持一致）
export const useFetchDialogList = (
  initialPageSize = 30,
  options?: { enabled?: boolean; owners?: string[] },
) => {
  const [searchString, setSearchString] = useState('')
  const [pagination, setPagination] = useState<PaginationState>({
    current: 1,
    pageSize: initialPageSize,
  })

  const debouncedSearchString = useDebouncedValue(searchString, 500)

  const handleInputChange = useCallback((value: string) => {
    setSearchString(value)
    // 搜索时重置到第一页
    setPagination((prev) => ({ ...prev, current: 1 }))
  }, [])

  const {
    data,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
    isPlaceholderData,
  } = useQuery({
    ...dialogListQueryOptions({
      keywords: debouncedSearchString,
      ...(options?.owners?.length ? { owner_ids: options.owners } : {}),
      page: pagination.current,
      page_size: pagination.pageSize,
    }),
    // Keep the current page while the next page or search loads.
    placeholderData: keepPreviousData,
    gcTime: 5 * 60 * 1000, // 5 分钟
    refetchOnWindowFocus: false,
    enabled: options?.enabled ?? true,
  })

  return {
    data: data ?? { dialogs: [], total: 0 },
    /** Nothing to show yet (first load); see fetching for refreshes. */
    loading: isLoading,
    fetching: isFetching,
    filtering: debouncedSearchString !== searchString || isPlaceholderData,
    isError,
    error,
    refetch,
    searchString,
    handleInputChange,
    pagination,
    setPagination,
  }
}

// 获取对话应用列表（简化版，向后兼容）
export const useDialogApps = (options?: { enabled?: boolean }) => {
  const { data, loading, isError, error, refetch } = useFetchDialogList(
    DIALOG_APPS_PAGE_SIZE,
    options,
  )
  return {
    data: data.dialogs,
    isLoading: loading,
    isError,
    error,
    refetch,
  }
}

// 获取对话应用详情
export const useDialogApp = (dialogId: string) => {
  return useQuery({
    queryKey: dialogKeys.detail(dialogId),
    queryFn: () => dialogAPI.getDetail(dialogId),
    enabled: !!dialogId,
    // The page says at once what is wrong and offers to try again.
    retry: false,
  })
}

/**
 * The app an address names: from the list the pickers read anyway, and asked
 * for on its own only when it is not in there.
 */
export const useDialogAppById = (id: string | null) => {
  const list = useDialogApps({ enabled: !!id })
  const listed = id ? list.data.find((app) => app.id === id) : undefined
  const own = useDialogApp(!id || listed || list.isLoading ? '' : id)
  const app = listed ?? own.data
  // An app that was read stays usable when reading it again fails.
  return { app, error: app ? null : own.error, refetch: own.refetch }
}

// 创建或更新对话应用
export const useSetDialogApp = () => {
  const queryClient = useQueryClient()

  return useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: (data: {
      dialog_id?: string
      name: string
      description: string
      icon: string
      prompt_config?: any
      kb_ids?: string[]
      dataset_ids?: string[]
    }) => {
      // 如果没有提供 prompt_config，添加一个默认的不包含 {knowledge} 的配置
      const requestData = {
        name: data.name,
        description: data.description,
        icon: data.icon,
        prompt_config: data.prompt_config || {
          system: '你是一个智能助手，请提供有帮助的回答。',
          prologue: '您好，我是您的助手！',
          empty_response: '',
          parameters: [],
        },
        dataset_ids: data.dataset_ids || data.kb_ids || [],
      }
      return data.dialog_id
        ? dialogAPI.updateChat(data.dialog_id, requestData)
        : dialogAPI.createChat(requestData)
    },
    onSuccess: (dialogApp, variables) => {
      // 更新缓存
      if (variables.dialog_id) {
        queryClient.setQueryData(
          dialogKeys.detail(variables.dialog_id),
          dialogApp,
        )
      }

      // 使对话应用列表查询失效
      queryClient.invalidateQueries({ queryKey: dialogKeys.all })

      toast.success(
        i18n.t(
          variables.dialog_id
            ? 'studio.feedback.updated'
            : 'studio.feedback.created',
        ),
      )
      return dialogApp
    },
    onError: () => {
      toast.error(i18n.t('studio.feedback.saveFailed'))
    },
  })
}

// 创建对话应用 (兼容旧接口)
export const useCreateDialogApp = () => {
  return useSetDialogApp()
}

// 更新对话应用
export const useUpdateDialogApp = () => {
  const queryClient = useQueryClient()

  return useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: ({
      dialogId,
      data,
    }: {
      dialogId: string
      data: Partial<DialogApp>
    }) => dialogAPI.update(dialogId, data),
    onSuccess: (updatedDialogApp) => {
      // 更新缓存
      queryClient.setQueryData(
        dialogKeys.detail(updatedDialogApp.id),
        updatedDialogApp,
      )

      // 使对话应用列表查询失效
      queryClient.invalidateQueries({ queryKey: dialogKeys.all })

      toast.success(i18n.t('studio.feedback.updated'))
    },
    onError: () => {
      toast.error(i18n.t('studio.feedback.saveFailed'))
    },
  })
}

// 删除对话应用
export const useDeleteDialogApps = () => {
  const queryClient = useQueryClient()

  return useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: dialogAPI.deleteSelected,
    onSuccess: ({ deleted, failed }) => {
      deleted.forEach((id) => {
        queryClient.removeQueries({ queryKey: dialogKeys.detail(id) })
      })
      if (failed.length) {
        toast.error(
          i18n.t('studio.feedback.deletePartial', {
            deleted: deleted.length,
            failed: failed.length,
          }),
        )
      } else {
        toast.success(i18n.t('studio.feedback.deleted'))
      }
    },
    onError: () => {
      toast.error(i18n.t('studio.feedback.deleteFailed'))
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: dialogKeys.lists() }),
  })
}

// 导出对话应用模版
export const useExportDialogApps = () => {
  return useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: (dialogIds: string[]) => dialogAPI.exportTemplates(dialogIds),
    onSuccess: () => {
      toast.success(i18n.t('studio.feedback.exported'))
    },
    onError: () => {
      toast.error(i18n.t('studio.feedback.exportFailed'))
    },
  })
}

// 导入对话应用模版
export const useImportDialogApps = () => {
  const queryClient = useQueryClient()

  return useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: (file: File) => dialogAPI.importTemplates(file),
    onSuccess: (result) => {
      const { imported, failed } = result
      if (imported.length > 0) {
        queryClient.invalidateQueries({ queryKey: dialogKeys.all })
      }
      if (failed.length > 0) {
        toast.error(
          i18n.t('studio.feedback.importPartial', {
            imported: imported.length,
            failed: failed.length,
          }),
        )
      } else if (imported.length > 0) {
        toast.success(
          i18n.t('studio.feedback.imported', { count: imported.length }),
        )
      } else {
        toast.info(i18n.t('studio.feedback.importEmpty'))
      }
    },
    onError: () => {
      toast.error(i18n.t('studio.feedback.importFailed'))
    },
  })
}
