import {
  captureDocumentOperation,
  type DocumentOperationRequest,
} from '@/api/knowledge-document-ingest'
/**
 * Document Request Hooks
 *
 * 使用 TanStack Query 管理文档相关的服务器状态
 */

import { useMemo } from 'react'
import {
  queryOptions,
  useQuery,
  useMutation,
  useMutationState,
  useQueryClient,
} from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import {
  captureDocumentStatusRequest,
  type DocumentStatusRequest,
} from '@/api/knowledge-document-status'
import { apiClient } from '@/api/client'
import { shareDocumentIngest } from './document-ingest-in-flight'
import { knowledgeAPI } from '@/api/knowledge'
import { knowledgeKeys } from './use-knowledge-request'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import type { Document, DocumentFilter } from '@/types/api'

// Query Keys 统一管理
export const documentKeys = {
  all: ['documents'] as const,
  lists: () => [...documentKeys.all, 'list'] as const,
  datasetLists: (id: string) => [...documentKeys.lists(), id] as const,
  documentChunks: (id: string) => [...documentKeys.all, 'chunks', id] as const,
  documentChunkList: (id: string) => ['documentChunks', id] as const,
  documentChunk: (id: string, datasetId: string, chunkId: string) =>
    ['documentChunks', id, 'chunk', datasetId, chunkId] as const,
  list: (knowledgeBaseId: string, params: Record<string, unknown>) =>
    [...documentKeys.lists(), knowledgeBaseId, params] as const,
  byIds: (knowledgeBaseId: string, ids: readonly string[]) =>
    [...documentKeys.datasetLists(knowledgeBaseId), 'ids', ids] as const,
  details: () => [...documentKeys.all, 'detail'] as const,
  detail: (id: string) => [...documentKeys.details(), id] as const,
  /** Mutation key of enable/disable requests, read while they are pending. */
  statusChange: () => [...documentKeys.all, 'status-change'] as const,
  filter: (knowledgeBaseId: string, keywords?: string) =>
    [
      ...documentKeys.all,
      'filter',
      knowledgeBaseId,
      ...(keywords ? [keywords] : []),
    ] as const,

  // 以下两个保留独立根（原页面内联形状，无失效方配对）：不并入 'documents'
  // 根，避免 metadata 等域对 ['documents'] 前缀的失效新增命中这两个查询
  standaloneDetail: (documentId: string | undefined) =>
    ['documentDetail', documentId] as const,
  chunkList: (
    documentId: string | undefined,
    page: number,
    pageSize: number,
    keywords: string,
    availableInt: number | undefined,
    datasetId?: string,
  ) =>
    [
      'documentChunks',
      documentId,
      page,
      pageSize,
      keywords,
      availableInt,
      ...(datasetId ? [datasetId] : []),
    ] as const,
}

// 获取当前知识库 ID
const useKnowledgeBaseIdFromRoute = (): string => {
  const { id, knowledgeBaseId } = useParams()
  return ((knowledgeBaseId || id) as string) || ''
}

// 文档运行状态常量
export const TaskStatus = {
  UNSTART: '0',
  RUNNING: '1',
  CANCEL: '2',
  DONE: '3',
  FAIL: '4',
} as const

// 获取文档列表
export interface UseFetchDocumentListParams {
  knowledgeBaseId?: string
  page?: number
  page_size?: number
  keywords?: string
  orderby?: string
  desc?: boolean
  filter_params?: DocumentFilter
  /** 是否启用智能轮询（有解析中的文档时自动轮询） */
  enableSmartPolling?: boolean
  /** 轮询间隔（毫秒），默认 5000 */
  pollingInterval?: number
  /**
   * Shows the dataset's previous rows while a different page or filter loads.
   * The caller must keep them inert: `isPrevious` tells them apart.
   */
  keepPrevious?: boolean
}

export const useFetchDocumentList = (
  params: UseFetchDocumentListParams = {},
) => {
  const routeKbId = useKnowledgeBaseIdFromRoute()
  const {
    knowledgeBaseId = routeKbId,
    page = 1,
    page_size = 20,
    keywords,
    orderby = 'create_time',
    desc = true,
    filter_params = {},
    enableSmartPolling = true,
    pollingInterval = 5000,
    keepPrevious = false,
  } = params

  const {
    data,
    isFetching,
    isPending,
    isError,
    isPlaceholderData,
    error,
    refetch,
  } = useQuery({
    queryKey: documentKeys.list(knowledgeBaseId, {
      page,
      page_size,
      keywords,
      orderby,
      desc,
      filter_params,
    }),
    queryFn: async () => {
      const response = await knowledgeAPI.document.list({
        kb_id: knowledgeBaseId,
        page,
        page_size,
        keywords,
        orderby,
        desc,
        filter_params,
      })
      return response
    },
    enabled: !!knowledgeBaseId,
    staleTime: 30 * 1000, // 30秒内数据被视为新鲜
    gcTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    placeholderData: keepPrevious
      ? (previous, query) =>
          query?.queryKey[2] === knowledgeBaseId ? previous : undefined
      : undefined,
    // Polling keeps the current key's data. A different filter or page must
    // not expose selectable rows from the previous request.
    refetchInterval: enableSmartPolling
      ? (query) => {
          const docs = query.state.data?.docs || []
          const hasParsingDocs = docs.some(
            (doc) => doc.run === TaskStatus.RUNNING,
          )
          return hasParsingDocs ? pollingInterval : false
        }
      : false,
  })

  return {
    documents: data?.docs ?? [],
    total: data?.total ?? 0,
    // isPending: 首次加载（没有数据时），用于显示骨架屏/空状态
    // isFetching: 任何请求进行中（包括轮询），用于显示加载指示器
    isLoading: isPending, // 首次加载状态，不会因轮询而闪烁
    isFetching, // 任何加载状态（可选用于显示小的加载指示器）
    isError,
    /** The rows answer the previous page or filter, not this one. */
    isPrevious: isPlaceholderData,
    error,
    refetch,
  }
}

/** Documents that something else refers to by ID, such as the sources of a
 * graph. One that was deleted or is out of reach is missing from the result. */
export const useDocumentsByIds = (
  knowledgeBaseId: string,
  ids: readonly string[],
  {
    enabled = true,
    refetchInterval,
  }: {
    enabled?: boolean
    refetchInterval?:
      number | false | ((docs: Document[] | undefined) => number | false)
  } = {},
) =>
  useQuery({
    queryKey: documentKeys.byIds(knowledgeBaseId, ids),
    // Share the list cache shape with mutations and source lookup. Consumers
    // selecting documents by ID still receive a plain array.
    queryFn: async () => {
      const docs = await knowledgeAPI.document.listByIds(knowledgeBaseId, ids)
      return { docs, total: docs.length }
    },
    select: (result) => result.docs,
    enabled: enabled && !!knowledgeBaseId && ids.length > 0,
    staleTime: refetchInterval === undefined ? 60 * 1000 : 0,
    refetchInterval:
      typeof refetchInterval === 'function'
        ? (query) => refetchInterval(query.state.data?.docs)
        : refetchInterval,
  })

// 删除文档
export const useDeleteDocument = (datasetId: string | undefined) => {
  const queryClient = useQueryClient()

  const { mutateAsync, isPending, isError, error } = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (documentIds: string | string[]) => {
      const ids = Array.isArray(documentIds) ? documentIds : [documentIds]
      if (!datasetId)
        throw new Error('A dataset is required to delete documents')
      await knowledgeAPI.document.delete(ids, datasetId)
      return datasetId
    },
    onSuccess: async (id) => {
      await Promise.all(
        [
          documentKeys.datasetLists(id),
          documentKeys.filter(id),
          knowledgeKeys.detail(id),
          knowledgeKeys.lists(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      )
    },
  })

  return {
    deleteDocument: mutateAsync,
    isLoading: isPending,
    isError,
    error,
  }
}

// 获取文档筛选选项
/** A knowledge base's document filters, shared with the route loader. */
export const documentFilterQueryOptions = (kbId: string, keywords?: string) =>
  queryOptions({
    queryKey: documentKeys.filter(kbId, keywords),
    queryFn: async () => {
      if (!kbId) return null
      const response = await knowledgeAPI.document.getFilter(kbId, keywords)
      return response.filter
    },
    staleTime: 60 * 1000,
  })

export const useFetchDocumentFilter = (
  knowledgeBaseId?: string,
  keywords?: string,
) => {
  const routeKbId = useKnowledgeBaseIdFromRoute()
  const kbId = knowledgeBaseId || routeKbId

  const { data, isFetching, isError, error, refetch } = useQuery({
    ...documentFilterQueryOptions(kbId, keywords),
    enabled: !!kbId,
    gcTime: 5 * 60 * 1000,
  })

  return {
    filterOptions: data ?? null,
    isLoading: isFetching,
    isError,
    error,
    refetch,
  }
}

// Each settled operation reconciles only the request's original dataset/documents.
export const useRunDocument = (datasetId: string) => {
  const queryClient = useQueryClient()
  const { mutateAsync, isPending, isError, error } = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async ({
      request,
      isCurrent,
    }: {
      request: DocumentOperationRequest
      isCurrent: () => boolean
    }) => {
      await shareDocumentIngest(queryClient, request, isCurrent, async () => {
        try {
          const { reparseOptions } = request
          if (reparseOptions || request.run === 0) {
            await knowledgeAPI.document.ingest(
              request.datasetId,
              request.docIds,
              {
                run: request.run,
                delete: reparseOptions?.deleteChunks ?? false,
                apply_kb: reparseOptions?.applyMetadataSettings ?? false,
              },
            )
          } else if (request.run === 1) {
            await knowledgeAPI.document.parse(request.datasetId, request.docIds)
          } else {
            await knowledgeAPI.document.stop(request.datasetId, request.docIds)
          }
        } finally {
          if (isCurrent()) {
            await Promise.all(
              [
                documentKeys.datasetLists(request.datasetId),
                documentKeys.filter(request.datasetId),
                knowledgeKeys.detail(request.datasetId),
                // The list shows which bases are parsing.
                knowledgeKeys.lists(),
                ...request.docIds.flatMap((id) => [
                  documentKeys.detail(id),
                  documentKeys.standaloneDetail(id),
                  documentKeys.documentChunks(id),
                  documentKeys.documentChunkList(id),
                ]),
              ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
            )
          }
        }
      })
      return request
    },
  })
  return {
    runDocument: (params: Omit<DocumentOperationRequest, 'datasetId'>) =>
      mutateAsync({
        isCurrent: apiClient.captureOwner(),
        request: captureDocumentOperation(
          datasetId,
          params.docIds,
          params.run,
          params.reparseOptions,
        ),
      }),
    isLoading: isPending,
    isError,
    error,
  }
}

/**
 * The state each document of a dataset is being switched to, by document id,
 * until its request has been answered and read back. Showing it is what makes
 * a switch move at once, and dropping it is what moves the switch back.
 */
export const usePendingDocumentStatuses = (
  datasetId?: string,
): ReadonlyMap<string, Document['status']> => {
  const requests = useMutationState({
    filters: { mutationKey: documentKeys.statusChange(), status: 'pending' },
    select: (mutation) =>
      mutation.state.variables as DocumentStatusRequest | undefined,
  })
  return useMemo(
    () =>
      new Map(
        requests.flatMap((request) =>
          request && request.datasetId === datasetId
            ? request.docIds.map((id) => [id, String(request.status)] as const)
            : [],
        ),
      ),
    [requests, datasetId],
  )
}

// 更改文档启用状态；partial 也可能已写入，始终对原请求的数据集对账。
export const useChangeDocumentStatus = () => {
  const queryClient = useQueryClient()
  const { mutateAsync, isPending, isError, error } = useMutation({
    mutationKey: documentKeys.statusChange(),
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: (request: DocumentStatusRequest) =>
      knowledgeAPI.document.changeStatus(request.datasetId, {
        doc_ids: request.docIds,
        status: request.status,
      }),
    // Another row's request may restart the readback below. What the server
    // confirmed is kept in the lists, so this row does not flip in between.
    onSuccess: (response, request) => {
      const status = String(request.status)
      const results = response as Record<string, { status?: unknown }> | null
      const confirmed = new Set(
        request.docIds.filter((id) => results?.[id]?.status === status),
      )
      if (!confirmed.size) return
      queryClient.setQueriesData<{ docs: Document[]; total: number }>(
        { queryKey: documentKeys.datasetLists(request.datasetId) },
        (list) =>
          list && {
            ...list,
            docs: list.docs.map((doc) =>
              confirmed.has(doc.id) ? { ...doc, status } : doc,
            ),
          },
      )
    },
    onSettled: async (_data, failure, request) => {
      const readback = Promise.all([
        queryClient.invalidateQueries({
          queryKey: documentKeys.datasetLists(request.datasetId),
        }),
        queryClient.invalidateQueries({
          queryKey: documentKeys.filter(request.datasetId),
        }),
        queryClient.invalidateQueries({
          queryKey: knowledgeKeys.detail(request.datasetId),
        }),
        ...request.docIds
          .flatMap((id) => [
            documentKeys.detail(id),
            documentKeys.standaloneDetail(id),
            documentKeys.documentChunks(id),
            documentKeys.documentChunkList(id),
          ])
          .map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ])
      // A refused switch moves back at once. A refused batch may still have
      // changed some of its rows, so it waits to show which.
      if (!failure || request.docIds.length > 1) await readback
    },
  })
  return {
    changeStatus: (request: DocumentStatusRequest) =>
      mutateAsync(
        captureDocumentStatusRequest(
          request.datasetId,
          request.docIds,
          request.status,
        ),
      ),
    isLoading: isPending,
    isError,
    error,
  }
}

// 重命名文档
export const useRenameDocument = () => {
  const queryClient = useQueryClient()

  const { mutateAsync, isPending, isError, error } = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (params: { docId: string; name: string }) => {
      const result = await knowledgeAPI.document.rename(
        params.docId,
        params.name,
      )
      return result
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: documentKeys.lists() })
    },
  })

  return {
    renameDocument: mutateAsync,
    isLoading: isPending,
    isError,
    error,
  }
}

// 下载文档
export const useDownloadDocument = () => {
  const { mutateAsync, isPending, isError, error } = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (params: { docId: string; filename?: string }) => {
      await knowledgeAPI.document.download(params.docId, params.filename)
      return params
    },
  })

  return {
    downloadDocument: mutateAsync,
    isLoading: isPending,
    isError,
    error,
  }
}
