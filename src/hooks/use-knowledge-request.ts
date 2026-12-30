/**
 * Knowledge Base Request Hooks
 *
 * 使用 TanStack Query 管理知识库相关的服务器状态
 *
 * 优点：
 * - 自动缓存管理，无需 localStorage
 * - 自动请求去重和并发控制
 * - 内置 loading/error 状态
 * - 支持缓存失效和自动刷新
 */

import {
  queryOptions,
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from '@tanstack/react-query'
import { useParams } from 'react-router'
import { knowledgeAPI, type DatasetListOrder } from '@/api/knowledge'
import { ROUTES } from '@/constants'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import type {
  CreateKBRequest,
  KnowledgeBase,
  UpdateKBRequest,
  KnowledgeGraph,
} from '@/types/api'

// Query Keys 统一管理
export const knowledgeKeys = {
  all: ['knowledge'] as const,
  lists: () => [...knowledgeKeys.all, 'list'] as const,
  owners: (actor: string | undefined) =>
    [...knowledgeKeys.lists(), 'owners', actor] as const,
  list: (params: Record<string, any>) =>
    [...knowledgeKeys.lists(), params] as const,
  details: () => [...knowledgeKeys.all, 'detail'] as const,
  detail: (id: string) => [...knowledgeKeys.details(), id] as const,
  tags: (ids: string[]) =>
    [...knowledgeKeys.all, 'tags', [...new Set(ids)].sort()] as const,
  graph: (id: string) => [...knowledgeKeys.detail(id), 'graph'] as const,
  // chat-settings 的简单知识库列表，沿用原内联 ['knowledgeBases'] 形状
  // （缓存为 kbs 数组，与 list() 的分页响应形态不同，刻意不共 key）
  simpleList: () => ['knowledgeBases'] as const,
}

// 获取当前知识库 ID
export const useKnowledgeBaseId = (): string => {
  const { id } = useParams()
  return (id as string) || ''
}

/** Where the knowledge graph of a whole knowledge base is built and read. */
export const datasetGraphPath = (id: string) =>
  `${ROUTES.KNOWLEDGE}/${encodeURIComponent(id)}/compilation?view=structure&kind=graph`

// 获取知识库列表
export interface UseFetchKnowledgeListParams {
  page?: number
  page_size?: number
  orderby?: DatasetListOrder
  desc?: boolean
  keywords?: string
  owner_ids?: string[]
  /** Only knowledge bases that use this parser, such as tag sets. */
  parser_id?: string
  /** Adds each base's document counts by parse status to its row. */
  include_parsing_status?: boolean
}

/** How often a list with parsing under way asks again. */
const KNOWLEDGE_POLL_MS = 5000

/**
 * One page of the knowledge base list, with the hook's defaults applied. The
 * hook and the route loaders that start the request ahead of the page build
 * it here, so they share one cache entry. Fresh for five minutes.
 */
export const knowledgeListQueryOptions = ({
  page = 1,
  page_size = 12,
  orderby = 'update_time',
  desc = true,
  keywords,
  owner_ids,
  parser_id,
  include_parsing_status,
}: UseFetchKnowledgeListParams = {}) => {
  const params = {
    page,
    page_size,
    orderby,
    desc,
    keywords,
    owner_ids,
    parser_id,
    include_parsing_status,
  }
  return queryOptions({
    queryKey: knowledgeKeys.list(params),
    queryFn: () => knowledgeAPI.knowledgeBase.list(params),
    staleTime: 5 * 60 * 1000,
  })
}

/** A knowledge base's detail, shared by its pages and their route loader. */
export const knowledgeDetailQueryOptions = (id: string) =>
  queryOptions({
    queryKey: knowledgeKeys.detail(id),
    queryFn: () => knowledgeAPI.knowledgeBase.get(id),
    staleTime: 5 * 60 * 1000,
  })

/** Visible dataset counts share list invalidation, but not its page or search. */
export function useFetchKnowledgeOwners(actor: string | undefined) {
  return useQuery({
    queryKey: knowledgeKeys.owners(actor),
    queryFn: ({ signal }) => knowledgeAPI.knowledgeBase.owners(signal),
    staleTime: 60_000,
    retry: false,
  })
}

export const useFetchKnowledgeList = (
  params: UseFetchKnowledgeListParams = {},
  /** Keeps asking while this holds for the loaded page and it is visible. */
  pollWhile?: (knowledgeBases: KnowledgeBase[]) => boolean,
) => {
  const {
    page = 1,
    page_size = 12,
    orderby = 'update_time',
    desc = true,
    keywords,
    owner_ids,
    parser_id,
    include_parsing_status,
  } = params

  const {
    data,
    isLoading,
    isFetching,
    isPlaceholderData,
    isError,
    error,
    refetch,
  } = useQuery({
    ...knowledgeListQueryOptions({
      page,
      page_size,
      orderby,
      desc,
      keywords,
      owner_ids,
      parser_id,
      include_parsing_status,
    }),
    // 组件卸载后缓存保留 10 分钟
    gcTime: 10 * 60 * 1000,
    // 窗口聚焦时不自动刷新（可选）
    refetchOnWindowFocus: false,
    // Paging and searching keep the current page on screen until the next
    // arrives, instead of swapping the whole list for a loading state.
    placeholderData: keepPreviousData,
    refetchInterval: pollWhile
      ? (query) =>
          pollWhile(query.state.data?.kbs ?? []) ? KNOWLEDGE_POLL_MS : false
      : false,
  })

  return {
    knowledgeBases: data?.kbs ?? [],
    total: data?.total ?? 0,
    /** Nothing to show yet (first load); see isFetching for refreshes. */
    isLoading,
    isFetching,
    /** The rows are those of the page or search before this one. */
    isPrevious: isPlaceholderData,
    isError,
    error,
    refetch,
  }
}

// 获取知识库详情
export const useFetchKnowledgeDetail = (
  id?: string,
  /** For a page that saves the whole of it, over whatever is stored now. */
  refetchOnMount?: 'always',
) => {
  const knowledgeBaseId = useKnowledgeBaseId()
  const targetId = id || knowledgeBaseId

  const { data, isFetching, isError, error, refetch } = useQuery({
    ...knowledgeDetailQueryOptions(targetId),
    enabled: !!targetId,
    refetchOnMount,
    gcTime: 10 * 60 * 1000,
  })

  return {
    knowledgeBase: data ?? null,
    isLoading: isFetching,
    isError,
    error,
    refetch,
  }
}

// 创建知识库
export const useCreateKnowledge = () => {
  const queryClient = useQueryClient()

  const { mutateAsync, isPending, isError, error } = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (params: CreateKBRequest) => {
      return queryClient.getQueryData(['backend-language']) === 'go'
        ? knowledgeAPI.knowledgeBase.create(params, 'go')
        : knowledgeAPI.knowledgeBase.create(params)
    },
    onSuccess: () => {
      // 创建成功后，使列表缓存失效
      queryClient.invalidateQueries({ queryKey: knowledgeKeys.lists() })
    },
  })

  return {
    createKnowledge: mutateAsync,
    isLoading: isPending,
    isError,
    error,
  }
}

// 更新知识库
export const useUpdateKnowledge = () => {
  const queryClient = useQueryClient()

  const { mutateAsync, isPending, isError, error } = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (params: UpdateKBRequest) => {
      if (queryClient.getQueryData(['backend-language']) === 'go')
        await knowledgeAPI.knowledgeBase.update(params, 'go')
      else await knowledgeAPI.knowledgeBase.update(params)
      return params
    },
    onSuccess: (data) => {
      // 更新成功后，使列表和详情缓存失效
      queryClient.invalidateQueries({ queryKey: knowledgeKeys.lists() })
      if (data.kb_id) {
        queryClient.invalidateQueries({
          queryKey: knowledgeKeys.detail(data.kb_id),
        })
      }
    },
  })

  return {
    updateKnowledge: mutateAsync,
    isLoading: isPending,
    isError,
    error,
  }
}

// 删除知识库
export const useDeleteKnowledge = () => {
  const queryClient = useQueryClient()

  const { mutateAsync, isPending, isError, error } = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (id: string) => {
      await knowledgeAPI.knowledgeBase.delete(id)
      return id
    },
    onSuccess: (deletedId) => {
      // 删除成功后，使列表缓存失效
      queryClient.invalidateQueries({ queryKey: knowledgeKeys.lists() })
      // 移除详情缓存
      queryClient.removeQueries({ queryKey: knowledgeKeys.detail(deletedId) })
    },
  })

  return {
    deleteKnowledge: mutateAsync,
    isLoading: isPending,
    isError,
    error,
  }
}

// 获取知识图谱
export const useFetchKnowledgeGraph = (id?: string) => {
  const knowledgeBaseId = useKnowledgeBaseId()
  const targetId = id || knowledgeBaseId

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: knowledgeKeys.graph(targetId),
    queryFn: async () => {
      const raw = await knowledgeAPI.knowledgeBase.getKnowledgeGraph(targetId)
      return normalizeGraphResponse(raw)
    },
    enabled: !!targetId,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  })

  return {
    data: data ?? null,
    // Not while it refreshes: the page would lose what is being looked at.
    isLoading,
    isError,
    error,
    refetch,
  }
}

/**
 * Normalize the knowledge graph API response.
 * Handles both our typed format { nodes, edges } and ragflow format { graph: { nodes, edges } }.
 */
export function normalizeGraphResponse(raw: unknown): KnowledgeGraph {
  const empty: KnowledgeGraph = { nodes: [], edges: [] }
  if (!raw || typeof raw !== 'object') return empty

  const obj = raw as Record<string, unknown>

  // ragflow format: { graph: { nodes, edges }, mind_map }
  const graphField = obj.graph
  const source =
    graphField && typeof graphField === 'object'
      ? (graphField as Record<string, unknown>)
      : obj

  const rawNodes = Array.isArray(source.nodes) ? source.nodes : []
  const rawEdges = Array.isArray(source.edges) ? source.edges : []

  // The canvas takes each ID once, over entities and relations together, and
  // refuses a relation without both of its ends.
  const nodes = new Map(
    rawNodes.map((n: Record<string, unknown>) => {
      const id = String(n.id ?? '')
      return [
        id,
        {
          id,
          label: String(n.label ?? n.name ?? n.id ?? ''),
          type: String(n.type ?? n.entity_type ?? ''),
          properties: n,
        },
      ]
    }),
  )
  const edges = new Map<string, KnowledgeGraph['edges'][number]>()
  rawEdges.forEach((e: Record<string, unknown>) => {
    const source = String(e.source ?? '')
    const target = String(e.target ?? '')
    if (!nodes.has(source) || !nodes.has(target)) return
    const name = String(e.id ?? `${source}\u2192${target}`)
    let id = name
    for (let n = 2; edges.has(id) || nodes.has(id); n += 1) id = `${name} ${n}`
    edges.set(id, {
      id,
      source,
      target,
      label: String(e.label ?? e.relation ?? ''),
      properties: e,
    })
  })

  return {
    ...(typeof source.directed === 'boolean' && { directed: source.directed }),
    nodes: [...nodes.values()],
    edges: [...edges.values()],
  }
}
