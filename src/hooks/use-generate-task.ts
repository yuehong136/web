/**
 * Generate Task Hooks (知识图谱 / RAPTOR)
 *
 * 统一管理知识库生成任务的启动、追踪、暂停和解绑。
 * 轮询策略：progress 在 [0,1) 时每 5s 刷新；完成/失败/空数据时停止。
 */

import {
  useQuery,
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { knowledgeAPI } from '@/api/knowledge'
import { agentAPI } from '@/api/agent'
import type { DatasetIndexType, IndexTrace } from '@/api/knowledge-index'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { compilationKeys } from './compilation-query-keys'
import { knowledgeKeys } from './use-knowledge-request'

// ============================================================================
// 类型定义
// ============================================================================

export enum GenerateTaskType {
  Graph = 'Graph',
  Raptor = 'RAPTOR',
}

export enum GenerateTaskStatus {
  Start = 'start',
  Running = 'running',
  Completed = 'completed',
  Failed = 'failed',
}

export type TraceInfo = IndexTrace

// ============================================================================
// Query Keys
// ============================================================================

export const generateKeys = {
  all: ['generate'] as const,
  trace: (kbId: string, type: GenerateTaskType) =>
    [...generateKeys.all, 'trace', kbId, type] as const,
}

// ============================================================================
// 状态推导
// ============================================================================

export function deriveTaskStatus(
  data: TraceInfo | null | undefined,
): GenerateTaskStatus {
  if (
    !data ||
    !('progress' in data) ||
    data.progress === undefined ||
    data.progress === null
  ) {
    return GenerateTaskStatus.Start
  }
  if (data.progress >= 1) return GenerateTaskStatus.Completed
  if (data.progress < 0) return GenerateTaskStatus.Failed
  return GenerateTaskStatus.Running
}

function isRunning(data: TraceInfo | null | undefined): boolean {
  return deriveTaskStatus(data) === GenerateTaskStatus.Running
}

// ============================================================================
// Hooks
// ============================================================================

const indexType = (type: GenerateTaskType): DatasetIndexType =>
  type === GenerateTaskType.Graph ? 'graph' : 'raptor'

const POLLING_INTERVAL = 5000

/** The graph is also built and read on the compilation page, from its own cache. */
function refreshGenerated(
  client: QueryClient,
  { kbId, type }: { kbId: string; type: GenerateTaskType },
) {
  const keys = [
    generateKeys.trace(kbId, type),
    knowledgeKeys.graph(kbId),
    knowledgeKeys.detail(kbId),
    ...(type === GenerateTaskType.Graph ? [compilationKeys.dataset(kbId)] : []),
  ]
  for (const queryKey of keys) void client.invalidateQueries({ queryKey })
}

/**
 * 追踪某个生成任务的实时进度
 */
export function useTraceKnowledgeTask(params: {
  kbId: string
  type: GenerateTaskType
  enabled?: boolean
}) {
  const { kbId, type, enabled = true } = params

  const { data, isFetching, isError, error, refetch } = useQuery<
    TraceInfo | Record<string, never>
  >({
    queryKey: generateKeys.trace(kbId, type),
    queryFn: async () => {
      return knowledgeAPI.generate.trace(kbId, indexType(type))
    },
    enabled: !!kbId && enabled,
    gcTime: 0,
    retry: 3,
    retryDelay: 1000,
    refetchInterval: (query) => {
      const d = query.state.data as TraceInfo | undefined
      return isRunning(d as TraceInfo | null | undefined)
        ? POLLING_INTERVAL
        : false
    },
  })

  const traceData = (data && 'id' in data ? data : null) as TraceInfo | null
  const status = deriveTaskStatus(traceData)

  return { traceData, status, isFetching, isError, error, refetch }
}

/**
 * 启动知识图谱或 RAPTOR 生成
 */
export function useRunKnowledgeTask() {
  const queryClient = useQueryClient()

  const { mutateAsync, isPending } = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (params: { kbId: string; type: GenerateTaskType }) => {
      return knowledgeAPI.generate.run(params.kbId, indexType(params.type))
    },
    onSettled: (_data, _error, variables) =>
      refreshGenerated(queryClient, variables),
  })

  return { runTask: mutateAsync, isRunning: isPending }
}

/**
 * 请求取消生成任务，保留产物和 trace，等待 worker 报告终态。
 */
export function usePauseKnowledgeTask() {
  const queryClient = useQueryClient()

  const { mutateAsync, isPending } = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (params: {
      taskId: string
      kbId: string
      type: GenerateTaskType
    }) => {
      if (params.type === GenerateTaskType.Graph) {
        await knowledgeAPI.generate.delete(params.kbId, 'graph', {
          wipe: false,
          taskId: params.taskId,
        })
      } else {
        await agentAPI.cancelDataflow(params.taskId)
      }
    },
    onSettled: (_data, _error, variables) =>
      refreshGenerated(queryClient, variables),
  })

  return { pauseTask: mutateAsync, isPausing: isPending }
}

/**
 * 删除生成结果（unbindPipelineTask）
 */
export function useUnbindKnowledgeTask() {
  const queryClient = useQueryClient()

  const { mutateAsync, isPending } = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (params: { kbId: string; type: GenerateTaskType }) => {
      return knowledgeAPI.generate.delete(params.kbId, indexType(params.type))
    },
    onSettled: (_data, _error, variables) =>
      refreshGenerated(queryClient, variables),
  })

  return { unbindTask: mutateAsync, isUnbinding: isPending }
}
