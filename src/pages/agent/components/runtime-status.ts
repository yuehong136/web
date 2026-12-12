import type { StatusDotTone } from '@/components/studio/collection-identity'
import { AgentRuntimeStatus } from '../features/runtime-workbench/types'

/** Run status as a status dot: running and preparing are the AI moment. */
export const RUNTIME_STATUS_TONE: Record<AgentRuntimeStatus, StatusDotTone> = {
  [AgentRuntimeStatus.IDLE]: 'neutral',
  [AgentRuntimeStatus.PREPARING]: 'running',
  [AgentRuntimeStatus.RUNNING]: 'running',
  [AgentRuntimeStatus.WAITING_INPUT]: 'warning',
  [AgentRuntimeStatus.SUCCESS]: 'success',
  [AgentRuntimeStatus.ERROR]: 'error',
  [AgentRuntimeStatus.STOPPED]: 'warning',
  [AgentRuntimeStatus.INTERRUPTED]: 'warning',
}

export const RUNTIME_STATUS_LABEL = {
  [AgentRuntimeStatus.IDLE]: 'agent.runtime.idle',
  [AgentRuntimeStatus.PREPARING]: 'agent.runtime.preparing',
  [AgentRuntimeStatus.RUNNING]: 'agent.runtime.running',
  [AgentRuntimeStatus.WAITING_INPUT]: 'agent.runtime.waitingInput',
  [AgentRuntimeStatus.SUCCESS]: 'agent.runtime.success',
  [AgentRuntimeStatus.ERROR]: 'agent.runtime.error',
  [AgentRuntimeStatus.STOPPED]: 'agent.runtime.outputDetached',
  [AgentRuntimeStatus.INTERRUPTED]: 'agent.runtimePanel.progress.interrupted',
} as const satisfies Record<AgentRuntimeStatus, string>
