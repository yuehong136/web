import { APIError } from '@/api/client-types'
import type { StatusDotTone } from '@/components/patterns/status-dot'
import type {
  ActionView,
  RunStatus,
  TargetView,
  Waiting,
} from '@/lib/runs/contract.generated'

/**
 * Codes of the protocol in words. The server says what happened with stable
 * codes only, and one that is newer than this page gets a general text.
 */
export const RUN_STATUS = {
  accepted: { tone: 'neutral', key: 'runs.status.queued' },
  queued: { tone: 'neutral', key: 'runs.status.queued' },
  running: { tone: 'running', key: 'runs.status.running' },
  waiting_input: { tone: 'warning', key: 'runs.status.waiting' },
  cancel_requested: { tone: 'info', key: 'runs.status.cancelRequested' },
  completed: { tone: 'success', key: 'runs.status.completed' },
  failed: { tone: 'error', key: 'runs.status.failed' },
  cancelled: { tone: 'neutral', key: 'runs.status.cancelled' },
  // Never shown as a failure: something may well have been done.
  interrupted: { tone: 'warning', key: 'runs.status.interrupted' },
} as const satisfies Record<RunStatus, { tone: StatusDotTone; key: string }>

const hasForms = (waiting: Waiting) => Object.keys(waiting.forms).length > 0

/** On the page of one run it is known who has to do something. */
export const statusCopy = (status: RunStatus, waiting: Waiting | null) => {
  if (status !== 'waiting_input' || !waiting) return RUN_STATUS[status]
  return {
    tone: 'warning',
    key: hasForms(waiting)
      ? 'runs.status.waitingForm'
      : 'runs.status.waitingApproval',
  } as const
}

export const ACTION_STATE = {
  open: { tone: 'info', key: 'runs.actions.open' },
  applied: { tone: 'success', key: 'runs.actions.applied' },
  not_applied: { tone: 'neutral', key: 'runs.actions.notApplied' },
  withdrawn: { tone: 'neutral', key: 'runs.actions.withdrawn' },
  unknown: { tone: 'warning', key: 'runs.actions.unknown' },
  conflict: { tone: 'warning', key: 'runs.actions.conflict' },
} as const satisfies Record<
  ActionView['state'],
  { tone: StatusDotTone; key: string }
>

export const failureKey = (code: string | null) => {
  switch (code) {
    case 'workflow_failed':
      return 'runs.ended.workflowFailed'
    case 'value_not_supported':
      return 'runs.ended.valueNotSupported'
    case 'model_not_supported':
      return 'runs.ended.modelNotSupported'
    case 'tool_not_declared':
      return 'runs.ended.toolNotDeclared'
    default:
      return 'runs.ended.failed'
  }
}

export const interruptionKey = (code: string | null) =>
  code === 'outcome_unknown'
    ? 'runs.ended.outcomeUnknown'
    : 'runs.ended.stopped'

/** Why no run can be started, and whether the text names a node. */
export const unavailableKey = (reason: TargetView['reason']) => {
  switch (reason) {
    case 'not_enabled':
      return 'runs.unavailable.notEnabled'
    case 'not_published':
      return 'runs.unavailable.notPublished'
    case 'not_accepting':
      return 'runs.unavailable.notAccepting'
    case 'form_required':
      return 'runs.unavailable.formRequired'
    case 'component_not_supported':
      return 'runs.unavailable.component'
    case 'tool_not_declared':
      return 'runs.unavailable.tool'
    case 'branch_dependency_not_selected':
    case 'dependency_not_completed':
      return 'runs.unavailable.branch'
    default:
      return 'runs.unavailable.graph'
  }
}

/** Whether this site answers about runs at all. */
export const isNotServed = (error: unknown): boolean =>
  error instanceof APIError &&
  (['RUNS_NOT_SERVED', 'INVALID_RESPONSE'].includes(error.code) ||
    (error.status === 404 && error.code === 'HTTP_ERROR'))

export const isSignedOut = (error: unknown): boolean =>
  error instanceof APIError && error.status === 401

export const isGone = (error: unknown): boolean =>
  error instanceof APIError && error.status === 404

export const errorKey = (error: unknown) => {
  if (!(error instanceof APIError)) return 'runs.errors.network'
  switch (error.code) {
    case 'INTERACTION_STATE_CONFLICT':
      return 'runs.errors.conflict'
    case 'RUN_STATE_CONFLICT':
      return 'runs.errors.ended'
    case 'INTERACTION_EXPIRED':
      return 'runs.errors.expired'
    case 'REQUEST_KEY_CLOSED':
    case 'RESERVATION_BATCH_CLOSED':
      return 'runs.errors.closed'
    case 'TARGET_REVISION_CONFLICT':
      return 'runs.errors.revision'
    case 'RUN_CAPACITY_EXCEEDED':
    case 'RUN_REQUEST_LIMIT':
      return 'runs.errors.capacity'
    case 'RUN_REQUEST_INVALID':
      return 'runs.errors.invalid'
    case 'RUN_NOT_FOUND':
      return 'runs.errors.gone'
    case 'NETWORK_ERROR':
    case 'TIMEOUT':
      return 'runs.errors.network'
    default:
      return 'runs.errors.unknown'
  }
}
