import { APIError, type ApiEnvelope } from './client-types'

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function invalid(): never {
  throw new APIError(502, 'INVALID_TRACE', 'Invalid execution trace')
}

/** An empty object is the only acknowledgement for a missing or expired log. */
export function executionTrace(envelope: ApiEnvelope<unknown>) {
  if (envelope?.retcode !== 0) invalid()
  const steps = envelope.data
  if (record(steps) && Object.keys(steps).length === 0) return []
  if (!Array.isArray(steps) || !steps.length) invalid()
  return steps.map((step: unknown) => {
    if (
      !record(step) ||
      typeof step.component_id !== 'string' ||
      !step.component_id.trim() ||
      !Array.isArray(step.trace) ||
      !step.trace.length ||
      !step.trace.every(record)
    )
      invalid()
    return { ...step, component_id: step.component_id, trace: step.trace }
  })
}

/** Cache only the names that this share is authorized to display. */
export function sharedToolNames(envelope: ApiEnvelope<unknown>) {
  return executionTrace(envelope).flatMap((step) => {
    if (Object.keys(step).length !== 2) invalid()
    return step.trace.map((call) => {
      if (
        Object.keys(call).length !== 3 ||
        typeof call.path !== 'string' ||
        typeof call.tool_name !== 'string' ||
        !call.tool_name.trim() ||
        (call.elapsed_time !== null &&
          (typeof call.elapsed_time !== 'number' ||
            !Number.isFinite(call.elapsed_time) ||
            call.elapsed_time < 0))
      )
        invalid()
      return call.tool_name
    })
  })
}
