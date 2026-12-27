/**
 * Data Source Request Hooks
 *
 * 使用 TanStack Query 管理数据源相关的服务器状态
 */

import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useSearchParams, useParams } from 'react-router-dom'
import { useMemo, useCallback, useState } from 'react'
import {
  datasourceAPI,
  type DataSourceSetRequest,
  type DataSourceUpdateRequest,
} from '@/api/datasource'
import { isNoAccess } from '@/pages/settings/datasource/access'
import { DataSourceStatus } from '@/pages/settings/datasource/types'
import type {
  IDataSource,
  IDataSourceBase,
  DataSourceKey,
  ICategorizedDataSource,
} from '@/pages/settings/datasource/types'
import { useDataSourceInfo } from '@/pages/settings/datasource/constants'
import { useTranslation } from 'react-i18next'
import { toast } from '@/lib/toast'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'

// Query Keys 统一管理
export const datasourceKeys = {
  all: ['data-source'] as const,
  lists: () => [...datasourceKeys.all, 'list'] as const,
  list: () => [...datasourceKeys.lists()] as const,
  details: () => [...datasourceKeys.all, 'detail'] as const,
  detail: (id: string) => [...datasourceKeys.details(), id] as const,
  allLogs: (id: string) => [...datasourceKeys.all, 'logs', id] as const,
  logs: (id: string, page: number) =>
    [...datasourceKeys.allLogs(id), page] as const,
  byKb: (kbId: string) => [...datasourceKeys.all, 'by-kb', kbId] as const,
}

/** Explicitly tests the saved configuration; does not mutate or refresh it. */
export const useTestDataSource = (
  id: string,
  failureKey = 'datasource.restApi.testFailed',
) => {
  const { t } = useTranslation()
  const mutation = useMutation({
    mutationFn: () => datasourceAPI.connector.test(id),
    meta: { errorFeedback: MutationErrorFeedback.Local },
    onSuccess: () => toast.success(t('datasource.restApi.testSuccess')),
    onError: () => toast.error(t(failureKey)),
  })
  return { handleTest: () => mutation.mutate(), isTesting: mutation.isPending }
}

const LOGS_PAGE_SIZE = 10

/** One page of runs; the first one also says how the source is doing. */
export const dataSourceLogsOptions = (id: string, page = 1) =>
  queryOptions({
    queryKey: datasourceKeys.logs(id, page),
    queryFn: () =>
      datasourceAPI.connector.logs(id, { page, page_size: LOGS_PAGE_SIZE }),
    enabled: !!id,
    // Long enough to open what a hover has read; runs change by the second.
    staleTime: 5_000,
  })

/**
 * 获取数据源列表。`live` keeps the statuses current while a source is syncing.
 */
export const useListDataSource = ({ live = false } = {}) => {
  const { dataSourceInfo } = useDataSourceInfo()

  const {
    data: list,
    error,
    isPending,
    isFetching,
    refetch,
  } = useQuery<IDataSource[]>({
    refetchInterval: (query) =>
      live &&
      query.state.data?.some(
        (source) => source.status === DataSourceStatus.RUNNING,
      )
        ? 5_000
        : false,
    queryKey: datasourceKeys.list(),
    queryFn: async () => {
      const response = await datasourceAPI.connector.list()
      return response
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  })

  // 按数据源类型分组
  const categorizedList = useMemo<ICategorizedDataSource[]>(() => {
    if (!list || list.length === 0) return []

    const categorizedData: Record<DataSourceKey, IDataSourceBase[]> =
      {} as Record<DataSourceKey, IDataSourceBase[]>

    list.forEach((item) => {
      const source = item.source
      if (!categorizedData[source]) {
        categorizedData[source] = []
      }
      categorizedData[source].push(item)
    })

    const result: ICategorizedDataSource[] = []
    Object.keys(categorizedData).forEach((key) => {
      const k = key as DataSourceKey
      if (dataSourceInfo[k]) {
        result.push({
          id: k,
          name: dataSourceInfo[k].name,
          description: dataSourceInfo[k].description,
          icon: dataSourceInfo[k].icon,
          list: categorizedData[k] || [],
        })
      }
    })

    return result
  }, [list, dataSourceInfo])

  return {
    list: list || [],
    categorizedList,
    error,
    isPending,
    isFetching,
    refetch,
  }
}

/**
 * 添加数据源
 */
export const useAddDataSource = () => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [addingModalVisible, setAddingModalVisible] = useState(false)
  const [addSource, setAddSource] = useState<
    | {
        id: DataSourceKey
        name: string
        description: string
        icon: React.ReactNode
      }
    | undefined
  >()

  const mutation = useMutation({
    // Connector requests can contain a service key. Release the submitted draft on settlement.
    gcTime: 0,
    mutationFn: (data: DataSourceSetRequest) =>
      datasourceAPI.connector.set(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: datasourceKeys.lists() })
      toast.success(t('common.operationSuccess'))
      setAddingModalVisible(false)
    },
    onError: () => {
      toast.error(t('common.operationFailed'))
    },
  })

  const showAddingModal = useCallback((source: typeof addSource) => {
    setAddSource(source)
    setAddingModalVisible(true)
  }, [])

  const hideAddingModal = useCallback(() => {
    setAddingModalVisible(false)
    setAddSource(undefined)
  }, [])

  const handleAddOk = useCallback(
    async (data: DataSourceSetRequest) => {
      try {
        await mutation.mutateAsync(data)
      } finally {
        mutation.reset()
      }
    },
    [mutation],
  )

  return {
    addSource,
    addLoading: mutation.isPending,
    addingModalVisible,
    showAddingModal,
    hideAddingModal,
    handleAddOk,
  }
}

/**
 * 删除数据源
 */
export const useDeleteDataSource = () => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  const mutation = useMutation({
    mutationFn: (id: string) => datasourceAPI.connector.delete(id),
    onSuccess: () => {
      // The knowledge bases it was linked to list their sources as well.
      queryClient.invalidateQueries({ queryKey: datasourceKeys.all })
      toast.success(t('common.deleted'))
    },
    onError: () => {
      toast.error(t('common.operationFailed'))
    },
  })

  return {
    deleteLoading: mutation.isPending,
    handleDelete: mutation.mutate,
    handleDeleteAsync: mutation.mutateAsync,
  }
}

/**
 * 获取数据源详情。打开页面后读到一次之前，`data` 可能是别的页面留下的副本，只够
 * 展示，不能拿来编辑。`isCurrent`：已读到；`hasFailed`：读过，最近一次没有成功
 */
export const useFetchDataSourceDetail = (id?: string) => {
  const [searchParams] = useSearchParams()
  const targetId = id || searchParams.get('id') || ''

  const { data, error, isFetching, isFetchedAfterMount, status, refetch } =
    useQuery<IDataSource>({
      queryKey: datasourceKeys.detail(targetId),
      refetchOnMount: 'always',
      refetchInterval: (query) =>
        query.state.data?.status === DataSourceStatus.RUNNING ||
        query.state.data?.status === DataSourceStatus.SCHEDULED
          ? 5_000
          : false,
      queryFn: async () => {
        const response = await datasourceAPI.connector.get(targetId)
        return response
      },
      retry: (failures, cause) => failures < 2 && !isNoAccess(cause),
      enabled: !!targetId,
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
    })

  return {
    data,
    error,
    isFetching,
    isCurrent: isFetchedAfterMount && status === 'success',
    hasFailed: isFetchedAfterMount && status === 'error',
    refetch,
  }
}

/**
 * 获取数据源日志
 */
export const useDataSourceLogs = (id: string, autoRefresh = false) => {
  const [page, setPage] = useState(1)

  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({
    ...dataSourceLogsOptions(id, page),
    refetchInterval: autoRefresh ? 5_000 : false,
    placeholderData: keepPreviousData,
  })
  const total = data?.total ?? 0

  return {
    logs: data?.logs ?? [],
    total,
    error,
    isPending,
    /** The rows still belong to the page before. */
    isPlaceholderData,
    refetch,
    pagination: { page, pageSize: LOGS_PAGE_SIZE, total },
    setPage,
  }
}

/** Always the newest runs, whichever page of the history is open. */
export const useLatestDataSourceLogs = (id: string, autoRefresh = false) =>
  useQuery({
    ...dataSourceLogsOptions(id),
    refetchInterval: autoRefresh ? 5_000 : false,
  })

const SYNC_CHANGES = {
  /** Restarts every task of the source, also one that is running. */
  syncNow: { reschedule: true },
  stop: { status: '2' },
  /** Queues what has no task yet, and leaves running ones alone. */
  resume: { status: '5' },
} as const satisfies Record<string, DataSourceUpdateRequest>

export type SyncChange = keyof typeof SYNC_CHANGES

/**
 * 立即同步、停止或恢复数据源
 */
export const useChangeDataSourceSync = (id: string) => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  const mutation = useMutation({
    mutationFn: (change: SyncChange) =>
      datasourceAPI.connector.update(id, SYNC_CHANGES[change]),
    onSuccess: (detail, change) => {
      queryClient.setQueryData(datasourceKeys.detail(id), detail)
      queryClient.invalidateQueries({ queryKey: datasourceKeys.all })
      toast.success(
        t(
          change === 'stop'
            ? 'datasource.sync.stopped'
            : 'datasource.sync.started',
        ),
      )
    },
    onError: () => {
      toast.error(t('common.operationFailed'))
    },
  })

  return {
    changeSync: mutation.mutate,
    pendingChange: mutation.isPending ? mutation.variables : undefined,
  }
}

/**
 * 重建数据源
 */
export const useDataSourceRebuild = () => {
  const { t } = useTranslation()
  const { id: kbId } = useParams()

  const mutation = useMutation({
    mutationFn: (sourceId: string) =>
      datasourceAPI.connector.rebuild(sourceId, kbId as string),
    onSuccess: () => {
      toast.success(t('common.operationSuccess'))
    },
    onError: () => {
      toast.error(t('common.operationFailed'))
    },
  })

  return {
    handleRebuild: mutation.mutate,
    isLoading: mutation.isPending,
  }
}

/**
 * 获取知识库关联的数据源列表
 */
export const useDataSourceByKb = (kbId: string) => {
  const { data, isFetching, refetch } = useQuery<IDataSourceBase[]>({
    queryKey: datasourceKeys.byKb(kbId),
    queryFn: async () => {
      const response = await datasourceAPI.connector.listByKb(kbId)
      return response
    },
    enabled: !!kbId,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  })

  return { dataSources: data || [], isFetching, refetch }
}

/**
 * 链接/解除链接数据源到知识库
 */
export const useLinkDataSource = (kbId: string) => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  const linkMutation = useMutation({
    mutationFn: ({
      connectorId,
      autoParse,
    }: {
      connectorId: string
      autoParse?: boolean
    }) => datasourceAPI.connector.link(connectorId, kbId, autoParse),
    onSuccess: () => {
      // Linking starts the source, so its own page and card change as well.
      queryClient.invalidateQueries({ queryKey: datasourceKeys.all })
      toast.success(t('common.operationSuccess'))
    },
    onError: () => {
      toast.error(t('common.operationFailed'))
    },
  })

  const unlinkMutation = useMutation({
    mutationFn: (connectorId: string) =>
      datasourceAPI.connector.unlink(connectorId, kbId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: datasourceKeys.all })
      toast.success(t('common.operationSuccess'))
    },
    onError: () => {
      toast.error(t('common.operationFailed'))
    },
  })

  const updateAutoMutation = useMutation({
    mutationFn: ({
      connectorId,
      autoParse,
    }: {
      connectorId: string
      autoParse: boolean
    }) => datasourceAPI.connector.updateAutoParse(connectorId, kbId, autoParse),
    // Pending until the list says so too: the switch shows the choice so long.
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: datasourceKeys.byKb(kbId) }),
    onError: () => {
      toast.error(t('common.operationFailed'))
    },
  })

  return {
    link: linkMutation.mutate,
    unlink: unlinkMutation.mutate,
    updateAutoParse: updateAutoMutation.mutate,
    savingAutoParse: updateAutoMutation.isPending
      ? updateAutoMutation.variables
      : undefined,
    isLinking: linkMutation.isPending,
    isUnlinking: unlinkMutation.isPending,
  }
}
