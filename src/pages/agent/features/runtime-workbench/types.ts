import type { TranscriptStore } from '@/lib/chat/transcript-store'
import type { RuntimeChatDraft } from '../../components/runtime-chat/types'
import type { INodeEvent } from '../../hooks/use-node-loading'
import type { BeginQuery } from '../../types'
import type {
  AgentXCardActionPayload,
  AgentXCardCommand,
  XCardStatus,
} from '../../x-card'

export enum RuntimeWorkbenchView {
  RUN = 'run',
  CONVERSATION = 'conversation',
  LOG = 'log',
}

export enum AgentRuntimeStatus {
  IDLE = 'idle',
  PREPARING = 'preparing',
  RUNNING = 'running',
  WAITING_INPUT = 'waiting_input',
  SUCCESS = 'success',
  ERROR = 'error',
  STOPPED = 'stopped',
  INTERRUPTED = 'interrupted',
}

export interface RuntimeAttachment {
  id?: string
  name: string
  type?: string
  mimeType?: string
  size?: number
  url?: string
  [key: string]: unknown
}

export interface RuntimeMessage {
  /** Known author of a local user turn; never inferred from the viewer. */
  authorId?: string
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  thinking?: string
  logEvents?: INodeEvent[]
  tips?: string
  answerCompleted?: boolean
  /** A Message that wrote this answer is set to be read aloud by itself. */
  autoPlay?: boolean
  separateInputPrompt?: boolean
  sourceMessageId?: string
  awaitingInputs?: BeginQuery[]
  /** The form this turn sent back to a paused run. */
  answers?: BeginQuery[]
  files?: RuntimeAttachment[]
  reference?: unknown
  error?: string
  interrupted?: boolean
  locallyStopped?: boolean
  serverCancelled?: boolean
  isStreaming?: boolean
  xCardCommands?: AgentXCardCommand[]
  xCardSurfaceIds?: string[]
  xCardStatus?: XCardStatus
  messageId?: string
  taskId?: string
}

export interface RuntimeWorkbenchSummary {
  status: AgentRuntimeStatus
  currentView: RuntimeWorkbenchView
  messageCount: number
  hasLogs: boolean
  sessionId?: string
  sessionName?: string
  lastRunAt?: number
  lastMessageId?: string
  lastTaskId?: string
  lastError?: string
}

export interface RuntimeWorkbenchProps {
  open: boolean
  view: RuntimeWorkbenchView
  controller: AgentRuntimeController
  /** In pixels, where the editor makes room for the panel. */
  width?: number
  onOpenChange: (open: boolean) => void
  onViewChange: (view: RuntimeWorkbenchView) => void
}

export interface StartRuntimeRequest {
  content?: string
  files?: RuntimeAttachment[]
}

export interface AgentRuntimeController {
  canvasId?: string
  beginInputs: BeginQuery[]
  isTaskMode: boolean
  sessionId?: string
  viewingSessionId?: string
  /** A deliberate session change resets drafts. An SSE session ID does not. */
  draftRevision: number
  recoverableDraft?: RuntimeChatDraft
  creatingSession: boolean
  /** The conversation's rows; read through the transcript hooks. */
  rows: TranscriptStore<RuntimeMessage>
  logEvents: INodeEvent[]
  summary: RuntimeWorkbenchSummary
  currentMessageId: string
  latestTaskId: string
  status: AgentRuntimeStatus
  loading: boolean
  saving: boolean
  hasMessages: boolean
  hasLogs: boolean
  lastNodeId?: string
  startButNotFinishedNodeIds: string[]
  successNodeIds: string[]
  errorNodeIds: string[]
  nodeElapsedMap: Record<string, number>
  lastError?: string
  handleRun: (values: BeginQuery[]) => Promise<void>
  handleSendMessage: (
    request: StartRuntimeRequest,
    onAccepted?: () => void,
  ) => Promise<void>
  handleSubmitAwaitingInputs: (
    messageId: string,
    values: BeginQuery[],
  ) => Promise<void>
  handleXCardAction: (payload: AgentXCardActionPayload) => Promise<void>
  handleStop: () => Promise<void>
  handleReset: () => void
  handleCreateSession: (name?: string) => Promise<void>
  handleSwitchViewingSession: (id: string | undefined) => void
  handleAdoptViewingSession: () => void
}
