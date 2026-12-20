import type { AgentSessionMessage, AgentTraceItem } from '@/types/agent'
import type { TraceRunViewModel } from '@/pages/agent/adapters/trace'
import type { BeginQuery } from '../../types'
import type {
  AgentRuntimeController,
  RuntimeAttachment,
} from '../runtime-workbench/types'

export type LogDetailSource =
  | { mode: 'live'; controller: AgentRuntimeController }
  | {
      mode: 'session'
      initialView?: 'transcript' | 'trace'
      canvasId: string
      sessionId: string
    }

export interface LogDetailViewModel {
  sessionId?: string
  sessionName?: string
  source?: string
  status:
    | 'running'
    | 'success'
    | 'error'
    | 'unknown'
    | 'idle'
    | 'stopped'
    | 'interrupted'
  usage?: {
    calls: number
    total: number
    split?: { input: number; output: number }
  }
  errorMessage?: string
  inputs: BeginQuery[]
  files: RuntimeAttachment[]
  latestOutput?: { kind: 'text' | 'json'; value: unknown }
  transcript: AgentSessionMessage[]
  traceItems: AgentTraceItem[]
  traceRun: TraceRunViewModel
  traceUnavailableReason?:
    'no-message-id' | 'redis-evicted' | 'fetching' | undefined
  rawSession?: unknown
}
