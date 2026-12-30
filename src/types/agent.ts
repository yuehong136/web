import type { Edge, Node } from '@xyflow/react'

export enum AgentCanvasType {
  AGENT = 'agent',
  PIPELINE = 'pipeline',
}

export enum AgentCanvasCategory {
  AGENT = 'agent_canvas',
  INGESTION = 'dataflow_canvas',
}

export enum AgentOperatorCategory {
  CORE = 'core',
  CONTROL = 'control',
  AGENT = 'agent',
  TOOL = 'tool',
  DATA = 'data',
  CONTENT = 'content',
  PIPELINE = 'pipeline',
  UTILITY = 'utility',
}

export enum AgentOperatorMode {
  AGENT = 'agent',
  PIPELINE = 'pipeline',
  SHARED = 'shared',
}

export type LocalizedText =
  | string
  | {
      en?: string
      zh?: string
      [locale: string]: string | undefined
    }

export interface AgentOperatorNode {
  component_name: string
  params: Record<string, unknown>
}

export interface AgentOperator {
  obj: AgentOperatorNode
  downstream: string[]
  upstream: string[]
  parent_id?: string
}

export interface AgentOperatorDefinition {
  type: string
  category: AgentOperatorCategory
  mode: AgentOperatorMode
  nodeType: string
  defaultName: string
  description: string
  iconKey: string
  allowSingleStepDebug?: boolean
  consumesBeginInputs?: boolean
  supportsStructuredOutput?: boolean
  supportsGlobalVariables?: boolean
  excludeFromDsl?: boolean
  isRootNode?: boolean
}

export type AgentDslComponents = Record<string, AgentOperator>

export interface AgentGlobalVariable {
  name?: string
  type?: string
  value?: unknown
  description?: string
  required?: boolean
  [key: string]: unknown
}

export interface AgentNodeData<TForm = unknown> {
  label: string
  name: string
  color?: string
  form?: TForm
  component_id?: string
  [key: string]: unknown
}

export type AgentGraphNode<TForm = unknown> = Node<AgentNodeData<TForm>>

export interface AgentGraph {
  nodes: AgentGraphNode[]
  edges: Edge[]
}

export interface AgentDsl {
  components: AgentDslComponents
  history: unknown[]
  path?: string[][]
  answer?: unknown[]
  graph?: AgentGraph
  messages: unknown[]
  reference: unknown[]
  globals: Record<string, unknown>
  variables?: Record<string, AgentGlobalVariable>
  retrieval: unknown[]
}

// Only directory rows carry a discriminator. Detail responses and older canvases omit it.
export const COMPILATION_GROUP = 'compilation_template_group'
export const CANVAS_CATEGORIES = [
  AgentCanvasCategory.AGENT,
  AgentCanvasCategory.INGESTION,
].join(',')

export interface AgentFlow {
  type?: 'agent'
  id: string
  title: LocalizedText
  description: LocalizedText
  avatar?: string
  canvas_type: string | null
  canvas_category?: string
  create_time: number
  update_time: number
  create_date?: string
  update_date?: string
  user_id: string
  tenant_id?: string
  permission: string
  tags?: string
  /** The owner's name and picture, as the list sends them. */
  nickname?: string
  tenant_avatar?: string | null
  release?: boolean
  /** When it was last published. The list sends this and not `release`, and
   * null for an agent that never was. */
  release_time?: number
  last_publish_time?: number
  datasets?: Array<{
    id: string
    name: string
    avatar?: string
  }>
  dsl: AgentDsl
}

export interface AgentTemplate extends AgentFlow {
  canvas_types?: string[]
  canvas_type: string | null
}

export interface AgentTagCount {
  tag: string
  count: number
}

export interface AgentListParams {
  page?: number
  page_size?: number
  orderby?: string
  desc?: boolean
  keywords?: string
  canvas_type?: AgentCanvasType | string
  canvas_category?: string
  owner_ids?: string[]
  tags?: string[]
}

export interface AgentSessionListParams {
  page?: number
  page_size?: number
  keywords?: string
  from_date?: string
  to_date?: string
  orderby?: string
  desc?: boolean
  id?: string
  user_id?: string
  dsl?: boolean
}

export interface CompilationGroupSummary extends Pick<
  AgentFlow,
  | 'id'
  | 'user_id'
  | 'tenant_id'
  | 'nickname'
  | 'tenant_avatar'
  | 'permission'
  | 'create_time'
  | 'update_time'
> {
  type: typeof COMPILATION_GROUP
  canvas_category: typeof COMPILATION_GROUP
  canvas_type: null
  title: string
  description?: string
  scope: 'file' | 'dataset'
  template_count: number
}

export type AgentCatalogItem = AgentFlow | CompilationGroupSummary

export interface AgentListResponse {
  canvas: AgentCatalogItem[]
  total: number
}

export interface SetAgentPayload {
  id?: string
  title: string
  description?: string
  dsl?: unknown
  canvas_type?: string
  canvas_category?: string
  avatar?: string
  permission?: string
  release?: boolean
}

export interface UpdateAgentSettingsPayload {
  id: string
  title: string
  description?: string
  avatar?: string
  permission?: string
}

export type AgentRunMode = 'draft' | 'published'

export interface CreateAgentSessionInput {
  name: string
  mode: AgentRunMode
}

export interface RunAgentPayload {
  id: string
  query?: string
  session_id?: string | null
  files?: unknown[]
  inputs?: Record<string, unknown>
  a2ui?: Array<Record<string, unknown>>
  metadata?: Record<string, unknown>
  mode?: AgentRunMode
  /** Legacy share links; new callers use mode. Session resumes omit both. */
  release?: boolean | string
  user_id?: string
}

export interface ExternalAgentCompletionPayload extends RunAgentPayload {
  betaToken: string
}

export interface DebugAgentNodePayload {
  canvas_id: string
  component_id: string
  inputs?: Record<string, unknown>
}

export interface AgentTraceItem {
  component_id: string
  component_name: string
  status: string
  elapsed_time?: number
  inputs?: Record<string, unknown>
  outputs?: Record<string, unknown>
  message?: string
  trace?: Array<{ message?: string; progress?: number } | AgentTraceItem>
  traces?: AgentTraceItem[]
  [key: string]: unknown
}

export interface AgentVersionSummary {
  id: string
  title?: string
  description?: string
  version_id?: string
  label?: string
  release?: boolean
  create_time?: number
  create_date?: string
  update_time?: number
  update_date?: string
  release_time?: number
  last_publish_time?: number
  /** Set while reading the list: only the start is on this canvas. */
  empty?: boolean
  [key: string]: unknown
}

export interface AgentSessionMessage {
  id?: string
  role?: string
  content?: string | null | Record<string, unknown> | Record<string, unknown>[]
  files?: unknown[]
  downloads?: unknown[]
  create_time?: number
  update_time?: number
  [key: string]: unknown
}

export interface AgentSession {
  id: string
  name?: string
  canvas_id?: string
  create_time?: number
  update_time?: number
  create_date?: string
  update_date?: string
  message_count?: number
  messages?: AgentSessionMessage[]
  errors?: string
  source?: string
  round?: number
  duration?: number
  tokens?: number
  reference?: unknown[]
  version_title?: string
  latestMessageId?: string
  latestOutput?: unknown
  [key: string]: unknown
}

export interface AgentSessionListResponse {
  sessions: AgentSession[]
  total: number
}

export interface AgentExternalInputs {
  avatar?: string
  title?: string
  prologue?: string
  mode?: string
  inputs?: Record<string, AgentShareInputField>
}

export interface AgentInputFormSchema {
  [key: string]: unknown
}

export interface AgentShareInputField {
  key?: string
  type?: string
  value?: string | number | boolean | Record<string, unknown> | unknown[]
  optional?: boolean
  required?: boolean
  name?: string
  label?: string
  order?: number
  options?: Array<string | number | boolean>
  [key: string]: unknown
}

export interface AgentShareSummary {
  avatar?: string
  title: string
  prologue?: string
  mode: string
  inputs: Record<string, AgentShareInputField>
}

export interface AgentPublishSummary {
  id: string
  title: string
  avatar?: string
  isPublished: boolean
  lastPublishedAt?: number
  datasets: Array<{
    id: string
    name: string
    avatar?: string
  }>
}

export interface AgentWebhookSummary {
  canvasId: string
  url: string
  status: 'active' | 'inactive'
  title: string
  lastTriggeredAt?: number
}

export interface AgentWebhookTestRequest {
  canvasId: string
  method: string
  query?: Record<string, string>
  headers?: Record<string, string>
  body?: unknown
  contentType?: string
}

export interface AgentWebhookTraceRequest {
  since_ts?: number
  webhook_id?: string
}

export interface AgentWebhookTraceEvent {
  event?: string
  message_id?: string
  task_id?: string
  timestamp?: number
  time?: number
  message?: string
  data?: Record<string, unknown>
  [key: string]: unknown
}

export interface AgentWebhookTraceResponse {
  webhook_id?: string | null
  events?: AgentWebhookTraceEvent[]
  next_since_ts?: number
  finished?: boolean
  [key: string]: unknown
}

export interface AgentWebhookTraceSummary {
  webhookId?: string
  events: AgentWebhookTraceEvent[]
  nextSinceTs?: number
  finished: boolean
  status: 'idle' | 'running' | 'success' | 'error'
  errorMessage?: string
  firstInput?: unknown
  latestOutput?: unknown
}

export interface AgentCanvasUploadResult {
  id?: string
  name?: string
  filename?: string
  extension?: string
  mime_type?: string
  mimeType?: string
  preview_url?: string | null
  url?: string
  size?: number
  created_at?: number
  created_by?: string
  [key: string]: unknown
}
