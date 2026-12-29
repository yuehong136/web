import { useTranslation } from 'react-i18next'
import i18n from '@/locales/i18n'
import { APIError } from '@/api/client-types'
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { agentAPI } from '@/api/agent'
import { toast } from '@/lib/toast'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { adaptAgentSession } from '@/pages/agent/adapters'
import { agentQueryKeys } from './agent-query-keys'
import type {
  CreateAgentSessionInput,
  DebugAgentNodePayload,
  AgentWebhookTestRequest,
  AgentDsl,
  AgentFlow,
  SetAgentPayload,
} from '@/types/agent'

interface UseSetAgentOptions {
  showToast?: boolean
  errorFeedback?: MutationErrorFeedback
}

/** What the pages read about an agent, after a save that went through. The
 * name stays as it is when none was sent. */
export function agentSaved(
  client: QueryClient,
  id: string,
  sent: Pick<SetAgentPayload, 'dsl' | 'release'> & { title?: string },
  updatedAt: number,
  autosave = false,
) {
  void client.invalidateQueries({ queryKey: agentQueryKeys.lists() })
  void client.invalidateQueries({ queryKey: agentQueryKeys.tagCounts() })
  if (!id) return
  // Cancel a stale read before committing the sent graph to the cache.
  const detail = agentQueryKeys.detail(id)
  if (autosave) void client.cancelQueries({ queryKey: detail, exact: true })
  client.setQueryData<AgentFlow>(
    detail,
    (current) =>
      current && {
        ...current,
        update_time: updatedAt,
        ...(sent.title === undefined ? {} : { title: sent.title }),
        // A saved canvas is the published one only when it was sent as such.
        ...(sent.dsl
          ? { dsl: sent.dsl as AgentDsl, release: sent.release === true }
          : {}),
      },
  )
  if (!autosave) void client.invalidateQueries({ queryKey: detail })
  void client.invalidateQueries({ queryKey: agentQueryKeys.versions(id) })
}

export const useSetAgent = (options?: UseSetAgentOptions) => {
  const queryClient = useQueryClient()
  const showToast = options?.showToast ?? true
  const errorFeedback =
    options?.errorFeedback ??
    (showToast ? MutationErrorFeedback.Local : MutationErrorFeedback.Global)

  const mutation = useMutation({
    meta: { errorFeedback },
    // Saves wait for each other: without a connection one has to fail, not wait.
    networkMode: 'always',
    mutationFn: async ({
      autosave: _,
      ...payload
    }: SetAgentPayload & { autosave?: boolean }) => {
      const saved = await agentAPI.setAgent(payload)
      const id = payload.id || ('id' in saved && saved.id)
      if (typeof id !== 'string' || !id)
        throw new APIError(502, 'INVALID_AGENT_ID', 'Missing canvas id')
      return { id, update_time: saved.update_time }
    },
    onSuccess: (data, variables) => {
      agentSaved(
        queryClient,
        data.id,
        variables,
        data.update_time,
        variables.autosave,
      )
      if (showToast) {
        toast.success(i18n.t('common.saved'))
      }
    },
    onError: () => {
      if (showToast) {
        toast.error(i18n.t('common.saveFailed'))
      }
    },
  })

  return {
    setAgent: mutation.mutateAsync,
    isLoading: mutation.isPending,
    isError: mutation.isError,
    error: mutation.error,
  }
}

/** Reliable runs that must end, or be checked, before their agent can go. */
function unfinishedRuns(error: unknown) {
  if (!(error instanceof APIError)) return null
  const { running, unsettled } = (error.details ?? {}) as Record<
    string,
    unknown
  >
  return typeof running === 'number' && typeof unsettled === 'number'
    ? { running, unsettled }
    : null
}

export const useDeleteAgent = () => {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: async (id: string) => agentAPI.deleteAgent(id),
    onSuccess: (_, id) => {
      void queryClient.invalidateQueries({ queryKey: agentQueryKeys.lists() })
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.tagCounts(),
      })
      queryClient.removeQueries({ queryKey: agentQueryKeys.detail(id) })
      toast.success(i18n.t('agents.feedback.deleted'))
    },
    onError: (error) => {
      const held = unfinishedRuns(error)
      toast.error(
        held
          ? i18n.t('agents.feedback.deleteBlocked', held)
          : i18n.t('agents.feedback.deleteFailed'),
      )
    },
  })

  return {
    deleteAgent: mutation.mutateAsync,
    isLoading: mutation.isPending,
    isError: mutation.isError,
    error: mutation.error,
  }
}

export const useUpdateAgentTags = () => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const mutation = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async ({
      agentId,
      tags,
    }: {
      agentId: string
      tags: string[]
    }) => {
      const saved = await agentAPI.updateAgentTags(agentId, tags)
      if (saved !== true)
        throw new APIError(500, 'INVALID_RESPONSE', 'Tag update failed')
      return saved
    },
    onSuccess: async (_, { agentId }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: agentQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: agentQueryKeys.tagCounts() }),
        queryClient.invalidateQueries({
          queryKey: agentQueryKeys.detail(agentId),
        }),
      ])
      toast.success(t('agents.tagsSaved'))
    },
    onError: () => toast.error(t('agents.tagsSaveFailed')),
  })
  return {
    updateAgentTags: mutation.mutateAsync,
    isLoading: mutation.isPending,
  }
}

export const useResetAgent = () => {
  const mutation = useMutation({
    mutationFn: async (id: string) => agentAPI.resetAgent(id),
    onSuccess: () => {
      toast.success('执行状态已重置')
    },
    onError: () => {
      toast.error('重置失败')
    },
  })

  return {
    resetAgent: mutation.mutateAsync,
    isLoading: mutation.isPending,
    isError: mutation.isError,
    error: mutation.error,
  }
}

export const useUpdateAgentSetting = () => {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: agentAPI.updateSetting,
    onSuccess: (receipt, variables) => {
      queryClient.setQueryData<AgentFlow>(
        agentQueryKeys.detail(variables.id),
        (current) =>
          current
            ? {
                ...current,
                update_time: receipt.update_time,
                title: variables.title,
                ...(variables.description !== undefined
                  ? { description: variables.description }
                  : {}),
                ...(variables.avatar !== undefined
                  ? { avatar: variables.avatar }
                  : {}),
                ...(variables.permission !== undefined
                  ? { permission: variables.permission }
                  : {}),
              }
            : current,
      )
      void queryClient.invalidateQueries({ queryKey: agentQueryKeys.lists() })
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.tagCounts(),
      })
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.detail(variables.id),
      })
      toast.success(i18n.t('common.saved'))
    },
    onError: () => {
      toast.error(i18n.t('common.saveFailed'))
    },
  })

  return {
    updateAgentSetting: mutation.mutateAsync,
    isLoading: mutation.isPending,
    isError: mutation.isError,
    error: mutation.error,
  }
}

export const useTestWebhook = () => {
  const mutation = useMutation({
    mutationFn: async (payload: AgentWebhookTestRequest) =>
      agentAPI.testWebhook(payload),
    onError: () => {
      toast.error('Webhook 测试失败')
    },
  })

  return {
    testWebhook: mutation.mutateAsync,
    isLoading: mutation.isPending,
    isError: mutation.isError,
    error: mutation.error,
  }
}

export const useDebugSingle = () => {
  const mutation = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (payload: DebugAgentNodePayload) =>
      agentAPI.debugSingle(payload),
  })

  return {
    debugSingle: mutation.mutateAsync,
    isLoading: mutation.isPending,
    isError: mutation.isError,
    error: mutation.error,
  }
}

export const useCancelConversation = () => {
  const mutation = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (taskId: string) => agentAPI.cancelTask(taskId),
  })

  return {
    cancelConversation: mutation.mutateAsync,
    isLoading: mutation.isPending,
    isError: mutation.isError,
    error: mutation.error,
  }
}

export const useCancelDataflow = () => {
  const mutation = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (taskId: string) => agentAPI.cancelDataflow(taskId),
  })

  return {
    cancelDataflow: mutation.mutateAsync,
    isLoading: mutation.isPending,
    isError: mutation.isError,
    error: mutation.error,
  }
}

export const useCreateAgentSession = (canvasId: string) => {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (input: CreateAgentSessionInput) =>
      adaptAgentSession(await agentAPI.createSession(canvasId, input)),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.sessionsByCanvas(canvasId),
      })
    },
  })

  return {
    createAgentSession: mutation.mutateAsync,
    isLoading: mutation.isPending,
    isError: mutation.isError,
    error: mutation.error,
  }
}

export const useDeleteAgentSession = (canvasId: string) => {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (sessionId: string) =>
      agentAPI.deleteSession(canvasId, sessionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.sessionsByCanvas(canvasId),
      })
    },
  })

  return {
    deleteAgentSession: mutation.mutateAsync,
    isLoading: mutation.isPending,
    isError: mutation.isError,
    error: mutation.error,
  }
}

export {
  useUploadCanvasFile,
  useUploadPublicCanvasFile,
  type UploadCanvasFileParams,
} from './use-agent-upload'
