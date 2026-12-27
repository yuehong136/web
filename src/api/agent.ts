import { API_BASE_URL, STORAGE_KEYS } from '@/constants'
import { resolveCanvasCategory } from '@/lib/agent-kind'
import { AgentCanvasType } from '@/types/agent'
import { apiClient } from './client'
import { createAgentCopy } from './agent-copy'
import { collectListWindow, isLargeListWindow } from './list-pagination'
import { requestTaskCancellation } from './agent-cancellation'
import { buildAgentRunBody } from './agent-execution'
import type {
  AgentCanvasUploadResult,
  CreateAgentSessionInput,
  AgentExternalInputs,
  AgentDsl,
  AgentFlow,
  AgentInputFormSchema,
  AgentListParams,
  AgentListResponse,
  AgentTagCount,
  AgentSessionListParams,
  AgentSession,
  AgentSessionListResponse,
  AgentTemplate,
  AgentTraceItem,
  AgentVersionSummary,
  AgentWebhookTestRequest,
  AgentWebhookTraceRequest,
  AgentWebhookTraceResponse,
  DebugAgentNodePayload,
  ExternalAgentCompletionPayload,
  RunAgentPayload,
  SetAgentPayload,
  UpdateAgentSettingsPayload,
} from '@/types/agent'

const EXTERNAL_API_BASE_URL = '/api'
const restBase = { baseURL: `${API_BASE_URL}/api` }

const getRuntimeApiBaseUrl = () =>
  import.meta.env?.VITE_API_BASE_URL || 'http://localhost:8000'

const getAuthToken = () =>
  typeof localStorage === 'undefined'
    ? null
    : localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN)

async function requestAgentCompletion(
  payload: RunAgentPayload,
  options?: { signal?: AbortSignal },
) {
  const token = getAuthToken()
  return fetch(`${getRuntimeApiBaseUrl()}/api/v1/agents/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      agent_id: payload.id,
      ...buildAgentRunBody(payload),
    }),
    signal: options?.signal,
  })
}

export function buildAgentSessionListQuery(
  params: AgentSessionListParams = {},
) {
  const query: Record<string, string | number | boolean> = {}

  if (params.page !== undefined) query.page = params.page
  if (params.page_size !== undefined) query.page_size = params.page_size
  if (params.keywords) query.keywords = params.keywords
  // The session table shows server-local dates. Keep calendar days free of UTC conversion.
  const calendarDay = /^\d{4}-\d{2}-\d{2}$/
  if (params.from_date)
    query.from_date = params.from_date.replace(calendarDay, '$& 00:00:00')
  if (params.to_date)
    query.to_date = params.to_date.replace(calendarDay, '$& 23:59:59')
  if (params.orderby) query.orderby = params.orderby
  if (params.desc !== undefined) query.desc = params.desc
  if (params.exp_user_id) query.exp_user_id = params.exp_user_id

  return query
}

export const agentAPI = {
  listIngestionComponents: (signal?: AbortSignal) =>
    apiClient.get<{ name: string; category: string }[]>('/components', {
      ...restBase,
      params: { category: 'ingestion' },
      signal,
    }),

  externalApiBase: {
    baseURL: EXTERNAL_API_BASE_URL,
  },

  listAgents: async (
    params: AgentListParams = {},
  ): Promise<AgentListResponse> => {
    if (isLargeListWindow(params))
      return collectListWindow(
        params,
        (page) => agentAPI.listAgents({ ...params, ...page }),
        'canvas',
      )
    const query: Record<string, string | number | boolean> = {}

    if (params.page !== undefined) query.page = params.page
    if (params.page_size !== undefined) query.page_size = params.page_size
    if (params.orderby) query.orderby = params.orderby
    if (params.desc !== undefined) query.desc = params.desc
    if (params.keywords || params.name)
      query.keywords = params.keywords || params.name || ''
    if (params.canvas_category) query.canvas_category = params.canvas_category
    if (params.canvas_type) query.canvas_type = params.canvas_type

    if (params.owner_ids?.length) query.owner_ids = params.owner_ids.join(',')
    if (params.tags?.length) query.tags = params.tags.join(',')

    return apiClient.get<AgentListResponse>('/agents', {
      ...restBase,
      params: query,
    })
  },

  listAgentTags: async (canvasCategory?: string) =>
    apiClient.get<AgentTagCount[]>('/agents/tags', {
      ...restBase,
      params: canvasCategory ? { canvas_category: canvasCategory } : {},
    }),

  updateAgentTags: async (agentId: string, tags: string[]) =>
    apiClient.put<boolean>(
      `/agents/${encodeURIComponent(agentId)}/tags`,
      { tags },
      restBase,
    ),

  fetchAgent: async (id: string) =>
    apiClient.get<AgentFlow>(`/agents/${encodeURIComponent(id)}`, restBase),

  setAgent: async (payload: SetAgentPayload) => {
    const canvasCategory =
      payload.canvas_category ??
      (payload.canvas_type === AgentCanvasType.AGENT ||
      payload.canvas_type === AgentCanvasType.PIPELINE
        ? resolveCanvasCategory(payload.canvas_type)
        : undefined)

    const nextPayload: Record<string, unknown> = {
      id: payload.id,
      title: payload.title,
      description: payload.description,
      dsl:
        typeof payload.dsl === 'string' || payload.dsl === undefined
          ? payload.dsl
          : JSON.stringify(payload.dsl),
      avatar: payload.avatar,
      permission: payload.permission,
    }

    if (payload.canvas_type !== undefined) {
      nextPayload.canvas_type = payload.canvas_type
    }

    if (canvasCategory) {
      nextPayload.canvas_category = canvasCategory
    }

    if (payload.release !== undefined) {
      nextPayload.release = payload.release
    }

    if (payload.id) {
      delete nextPayload.id
      return apiClient.put<AgentFlow>(
        `/agents/${encodeURIComponent(payload.id)}`,
        nextPayload,
        restBase,
      )
    }

    return apiClient.post<AgentFlow>('/agents', nextPayload, restBase)
  },

  deleteAgent: async (id: string) =>
    apiClient.delete(`/agents/${encodeURIComponent(id)}`, restBase),

  runAgent: requestAgentCompletion,
  runAgentSession: requestAgentCompletion,

  resetAgent: async (id: string) =>
    apiClient.post(`/agents/${encodeURIComponent(id)}/reset`, {}, restBase),

  debugNode: async (payload: DebugAgentNodePayload) =>
    apiClient.post(
      `/agents/${encodeURIComponent(payload.canvas_id)}/components/${encodeURIComponent(payload.component_id)}/debug`,
      { params: payload.inputs || {} },
      restBase,
    ),

  debugSingle: async (payload: DebugAgentNodePayload) =>
    apiClient.post(
      `/agents/${encodeURIComponent(payload.canvas_id)}/components/${encodeURIComponent(payload.component_id)}/debug`,
      { params: payload.inputs || {} },
      restBase,
    ),

  fetchVersions: async (id: string) =>
    apiClient.get<AgentVersionSummary[]>(
      `/agents/${encodeURIComponent(id)}/versions`,
      restBase,
    ),

  fetchVersion: async (agentId: string, versionId: string) =>
    apiClient.get<AgentFlow>(
      `/agents/${encodeURIComponent(agentId)}/versions/${encodeURIComponent(versionId)}`,
      restBase,
    ),

  createAgentFromVersion: (title: string, dsl: AgentDsl) =>
    createAgentCopy(title, dsl),
  createAgentCopy,

  // Transient Redis trace, fetched once after the run without polling.
  fetchSharedTrace: async (
    agent: string,
    message: string,
    token: string,
    signal?: AbortSignal,
  ) =>
    apiClient.get<unknown>(
      `/agentbots/${encodeURIComponent(agent)}/logs/${encodeURIComponent(message)}`,
      {
        ...agentAPI.externalApiBase,
        skipAuth: true,
        headers: { Authorization: `Bearer ${token}` },
        signal,
      },
    ),

  fetchTrace: async (
    canvasId: string,
    messageId: string,
    signal?: AbortSignal,
  ) =>
    apiClient.get<AgentTraceItem[]>(
      `/agents/${encodeURIComponent(canvasId)}/logs/${encodeURIComponent(messageId)}`,
      { ...restBase, signal },
    ),

  fetchTemplates: async () =>
    apiClient.get<AgentTemplate[]>('/agents/templates', restBase),

  fetchPrompt: async () =>
    apiClient.get<Record<string, string>>('/agents/prompts', restBase),

  updateSetting: async (payload: UpdateAgentSettingsPayload) =>
    apiClient.put(
      `/agents/${encodeURIComponent(payload.id)}`,
      {
        title: payload.title,
        description: payload.description,
        avatar: payload.avatar,
        permission: payload.permission,
      },
      restBase,
    ),

  testDbConnect: async (payload: Record<string, unknown>) =>
    apiClient.post('/agents/test_db_connection', payload, restBase),

  uploadFile: async (canvasId: string, file: File | File[]) =>
    Array.isArray(file)
      ? apiClient.uploadRepeated(
          `/agents/${encodeURIComponent(canvasId)}/upload`,
          'file',
          file,
          undefined,
          restBase,
        )
      : apiClient.upload(
          `/agents/${encodeURIComponent(canvasId)}/upload`,
          file,
          undefined,
          restBase,
        ),

  uploadPublicFile: async (
    canvasId: string,
    file: File | File[],
    betaToken: string,
  ) =>
    Array.isArray(file)
      ? apiClient.uploadRepeated(
          `/agents/${encodeURIComponent(canvasId)}/upload`,
          'file',
          file,
          undefined,
          {
            skipAuth: true,
            baseURL: EXTERNAL_API_BASE_URL,
            headers: { Authorization: `Bearer ${betaToken}` },
          },
        )
      : apiClient.upload(
          `/agents/${encodeURIComponent(canvasId)}/upload`,
          file,
          undefined,
          {
            skipAuth: true,
            baseURL: EXTERNAL_API_BASE_URL,
            headers: { Authorization: `Bearer ${betaToken}` },
          },
        ),

  fetchCanvasSSE: async (canvasId: string) =>
    apiClient.get<AgentFlow>(
      `/agents/${encodeURIComponent(canvasId)}`,
      restBase,
    ),

  fetchAgentAvatar: async (canvasId: string) =>
    apiClient.get<AgentFlow>(
      `/agents/${encodeURIComponent(canvasId)}`,
      restBase,
    ),

  /** Lists persisted sessions for a canvas. */
  fetchSessions: async (
    canvasId: string,
    params: AgentSessionListParams = {},
    options?: { allPages?: boolean },
  ): Promise<AgentSessionListResponse | AgentSession[]> => {
    if (options?.allPages || isLargeListWindow(params))
      return collectListWindow(
        options?.allPages ? null : params,
        (page) =>
          apiClient.get<AgentSessionListResponse>(
            `/agents/${encodeURIComponent(canvasId)}/sessions`,
            {
              ...restBase,
              params: buildAgentSessionListQuery({ ...params, ...page }),
            },
          ),
        'sessions',
      )
    return apiClient.get<AgentSessionListResponse | AgentSession[]>(
      `/agents/${encodeURIComponent(canvasId)}/sessions`,
      {
        ...restBase,
        params: buildAgentSessionListQuery(params),
      },
    )
  },

  fetchSession: async (canvasId: string, sessionId: string) =>
    apiClient.get<AgentSession>(
      `/agents/${encodeURIComponent(canvasId)}/sessions/${encodeURIComponent(sessionId)}`,
      restBase,
    ),

  createSession: async (canvasId: string, input: CreateAgentSessionInput) =>
    apiClient.post<AgentSession>(
      `/agents/${encodeURIComponent(canvasId)}/sessions`,
      { name: input.name, release: input.mode === 'published' },
      restBase,
    ),

  deleteSession: async (canvasId: string, sessionId: string) =>
    apiClient.delete(
      `/agents/${encodeURIComponent(canvasId)}/sessions/${encodeURIComponent(sessionId)}`,
      restBase,
    ),

  cancelTask: async (taskId: string) =>
    requestTaskCancellation(taskId, restBase),

  cancelDataflow: async (taskId: string) =>
    requestTaskCancellation(taskId, restBase),

  inputForm: async (canvasId: string, componentId: string) =>
    apiClient.get<AgentInputFormSchema>(
      `/agents/${encodeURIComponent(canvasId)}/components/${encodeURIComponent(componentId)}/input-form`,
      restBase,
    ),

  fetchExternalAgentInputs: async (
    canvasId: string,
    betaToken: string,
    release = false,
  ) =>
    apiClient.get<AgentExternalInputs>(
      `/agentbots/${canvasId}/inputs${release ? '?release=true' : ''}`,
      {
        ...agentAPI.externalApiBase,
        skipAuth: true,
        headers: { Authorization: `Bearer ${betaToken}` },
      },
    ),

  runExternalAgent: async (
    payload: ExternalAgentCompletionPayload,
    options?: {
      signal?: AbortSignal
    },
  ) => {
    const body = buildAgentRunBody(payload)
    const search = body.release ? '?release=true' : ''
    return fetch(
      `${EXTERNAL_API_BASE_URL}/v1/agentbots/${encodeURIComponent(payload.id)}/completions${search}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${payload.betaToken}`,
        },
        body: JSON.stringify(body),
        signal: options?.signal,
      },
    )
  },

  uploadCanvasFileWithProgress: async (
    canvasId: string,
    file: File,
    onProgress?: (progress: number) => void,
    signal?: AbortSignal,
    options?: {
      skipAuth?: boolean
      baseURL?: string
      authorization?: string
    },
  ) => {
    return new Promise<AgentCanvasUploadResult>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      const baseURL =
        options?.baseURL ??
        import.meta.env?.VITE_API_BASE_URL ??
        'http://localhost:8000'

      xhr.open(
        'POST',
        `${baseURL}/api/v1/agents/${encodeURIComponent(canvasId)}/upload`,
      )

      const token = options?.skipAuth
        ? null
        : localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN)
      const authorization =
        options?.authorization ?? (token ? `Bearer ${token}` : null)
      if (authorization) {
        xhr.setRequestHeader('Authorization', authorization)
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          onProgress?.(Math.round((event.loaded / event.total) * 100))
        }
      }

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const response = JSON.parse(xhr.responseText)
            if (response.code === 0 || response.retcode === 0) {
              resolve(response.data)
              return
            }
            reject(
              new Error(response.message || response.retmsg || 'Upload failed'),
            )
          } catch {
            reject(new Error('Invalid response format'))
          }
          return
        }

        reject(new Error(`HTTP ${xhr.status}: ${xhr.statusText}`))
      }

      xhr.onerror = () => reject(new Error('Network error'))
      xhr.ontimeout = () => reject(new Error('Upload timeout'))

      if (signal) {
        signal.addEventListener('abort', () => {
          xhr.abort()
          reject(new Error('Upload cancelled'))
        })
      }

      const formData = new FormData()
      formData.append('file', file)
      xhr.send(formData)
    })
  },

  uploadPublicCanvasFileWithProgress: async (
    canvasId: string,
    file: File,
    betaToken: string,
    onProgress?: (progress: number) => void,
    signal?: AbortSignal,
  ) =>
    agentAPI.uploadCanvasFileWithProgress(canvasId, file, onProgress, signal, {
      skipAuth: true,
      baseURL: '',
      authorization: `Bearer ${betaToken}`,
    }),

  testWebhook: async ({
    canvasId,
    method,
    query,
    headers,
    body,
    contentType,
  }: AgentWebhookTestRequest) => {
    const search = new URLSearchParams()
    Object.entries(query || {}).forEach(([key, value]) => {
      if (value !== '') {
        search.set(key, value)
      }
    })

    const requestHeaders = new Headers(headers)
    const inner = requestHeaders.get('Authorization')
    requestHeaders.delete('Authorization')
    if (inner) requestHeaders.set('X-Webhook-Authorization', inner)
    const token = getAuthToken()
    if (token) requestHeaders.set('Authorization', `Bearer ${token}`)

    let requestBody: BodyInit | undefined
    const upperMethod = method.toUpperCase()

    if (!['GET', 'HEAD'].includes(upperMethod)) {
      if (contentType === 'application/x-www-form-urlencoded') {
        const formBody = new URLSearchParams()
        Object.entries((body || {}) as Record<string, unknown>).forEach(
          ([key, value]) => {
            formBody.set(key, String(value ?? ''))
          },
        )
        requestBody = formBody
        requestHeaders.set('Content-Type', contentType)
      } else if (contentType === 'text/plain') {
        requestBody =
          typeof body === 'string' ? body : JSON.stringify(body ?? {})
        requestHeaders.set('Content-Type', contentType)
      } else if (contentType === 'multipart/form-data') {
        const formData = new FormData()
        Object.entries((body || {}) as Record<string, unknown>).forEach(
          ([key, value]) => {
            formData.append(
              key,
              value instanceof Blob ? value : String(value ?? ''),
            )
          },
        )
        requestBody = formData
      } else {
        requestBody = JSON.stringify(body || {})
        requestHeaders.set('Content-Type', contentType || 'application/json')
      }
    }

    return fetch(
      `${EXTERNAL_API_BASE_URL}/v1/agents/${encodeURIComponent(canvasId)}/webhook/test${search.toString() ? `?${search.toString()}` : ''}`,
      {
        method: upperMethod,
        redirect: 'error',
        headers: requestHeaders,
        body: requestBody,
      },
    )
  },

  fetchWebhookTrace: async (
    canvasId: string,
    payload: AgentWebhookTraceRequest = {},
  ) =>
    apiClient.get<AgentWebhookTraceResponse>(
      `/agents/${canvasId}/webhook/logs`,
      {
        ...agentAPI.externalApiBase,
        skipAuth: true,
        params: payload,
      },
    ),

  downloadFile: async (fileId: string) =>
    apiClient.get(`/agents/download`, {
      ...restBase,
      params: {
        id: fileId,
      },
    }),
}
