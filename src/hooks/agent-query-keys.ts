import type {
  AgentSessionListParams,
  AgentWebhookTraceRequest,
} from '@/types/agent'

/**
 * Query keys of the agent domain. They live apart from the hooks so a page
 * that needs one query (the shared agent page, for one) does not load the
 * canvas adapters with it.
 */
export const agentQueryKeys = {
  all: ['agent'] as const,
  lists: () => [...agentQueryKeys.all, 'list'] as const,
  list: (params: Record<string, unknown>) =>
    [...agentQueryKeys.lists(), params] as const,
  /** The names the command palette finds, without the canvases behind them. */
  names: (keywords: string) =>
    [...agentQueryKeys.lists(), 'names', keywords] as const,
  tagCounts: () => [...agentQueryKeys.all, 'tags'] as const,
  tags: (canvasCategory?: string) =>
    [...agentQueryKeys.tagCounts(), canvasCategory] as const,
  detail: (id: string) => [...agentQueryKeys.all, 'detail', id] as const,
  templates: () => [...agentQueryKeys.all, 'templates'] as const,
  prompts: () => [...agentQueryKeys.all, 'prompts'] as const,
  versions: (id: string) => [...agentQueryKeys.all, 'versions', id] as const,
  // A save can refresh or publish a draft in place. Invalidate its details
  // with the parent timeline even if the version ID has not changed.
  version: (canvasId: string, versionId: string) =>
    [...agentQueryKeys.versions(canvasId), versionId] as const,
  trace: (canvasId: string, messageId: string) =>
    [...agentQueryKeys.all, 'trace', canvasId, messageId] as const,
  inputForm: (canvasId: string, componentId: string) =>
    [...agentQueryKeys.all, 'input-form', canvasId, componentId] as const,
  sessionsByCanvas: (canvasId: string) =>
    [...agentQueryKeys.all, 'sessions', canvasId] as const,
  sessions: (canvasId: string, params?: AgentSessionListParams) =>
    [...agentQueryKeys.sessionsByCanvas(canvasId), params || {}] as const,
  session: (canvasId: string, sessionId: string) =>
    [...agentQueryKeys.all, 'session', canvasId, sessionId] as const,
  avatar: (id: string) => [...agentQueryKeys.all, 'avatar', id] as const,
  sse: (id: string) => [...agentQueryKeys.all, 'sse', id] as const,
  sharedTrace: (id: string, message: string, visit: string) =>
    [...agentQueryKeys.all, 'shared-trace', id, message, visit] as const,
  externalInputs: (id: string, visit: string) =>
    [...agentQueryKeys.all, 'external-inputs', id, visit] as const,
  webhookTrace: (id: string, params: AgentWebhookTraceRequest) =>
    [...agentQueryKeys.all, 'webhook-trace', id, params] as const,
  deliveryToken: () => [...agentQueryKeys.all, 'delivery-token'] as const,
  // 独立根，沿用原内联形状（无失效方配对；不并入 'agent' 根以保证零漂移迁移）
  pipelineTrace: (canvasId: string | undefined, messageId: string) =>
    ['pipeline-trace', canvasId, messageId] as const,
}
