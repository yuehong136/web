import type {
  AgentRunMode,
  AgentSession,
  AgentSessionListParams,
} from '@/types/agent'
import type { BeginQuery } from '../types'
import type { RuntimeTranscript } from '../features/runtime-workbench/runtime-transcript'
import type {
  AgentRuntimeStatus,
  RuntimeAttachment,
} from '../features/runtime-workbench/types'

export enum ExploreDebugTab {
  SUMMARY = 'summary',
  LOG = 'log',
  RAW = 'raw',
}

export interface ExploreSessionListParams extends AgentSessionListParams {
  page: number
  page_size: number
  orderby: string
  desc: boolean
}

export interface ExploreSession extends AgentSession {
  isTemporary?: boolean
}

export interface ExploreSendRequest {
  content?: string
  files?: RuntimeAttachment[]
}

export interface ExploreSelection {
  actor?: string
  canvasId: string
  sessionId: string
  isNew: boolean
  revision: number
  mode?: AgentRunMode
}

export interface ExploreRequestOwner {
  selection: ExploreSelection
  sessionId: string
  controller: AbortController
  assistantId?: string
}

export interface ExploreSessionView {
  selection: ExploreSelection
  /**
   * The messages this page added to the selected session. They live outside
   * React state, so a streamed chunk renders its own row and not the page.
   */
  transcript: RuntimeTranscript
  status: AgentRuntimeStatus
  lastError?: string
  currentMessageId?: string
  latestTaskId?: string
  hasLocalMessages: boolean
  parameterDialogOpen: boolean
  submittedBeginInputs: BeginQuery[] | null
  pendingRequest: ExploreSendRequest | null
}

export interface ExploreRunRequest extends ExploreSendRequest {
  runtimeInputs: Record<string, unknown>
  a2ui?: Array<Record<string, unknown>>
  metadata?: Record<string, unknown>
  appendUserMessage: boolean
  userMessageContent?: string
  /** The form this turn sends back to a paused run. */
  answers?: BeginQuery[]
  /** The composer draft this run was sent from; reported once it is accepted. */
  draft?: ExploreSendRequest
}
