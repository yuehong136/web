import { mergeSurfaceIds } from '../../x-card'
import type { INodeEvent } from '../../hooks/use-node-loading'
import { isRuntimeToolEvent, readerToolEvent } from './runtime-tool-calls'
import {
  runtimeStepError,
  shouldStoreRuntimeThoughtEvent,
} from './thought-chain-utils'
import type { RuntimeMessage } from './types'
import {
  consumeRuntimeMessageChunk,
  type NormalizedRuntimeEvent,
} from './utils'
import {
  applyRuntimeUserInputs,
  completeRuntimeMessage,
  mergeRuntimeAttachments,
} from './wait-messages'

type RuntimeMessageChange = (message: RuntimeMessage) => RuntimeMessage
type AnswerState = ReturnType<typeof consumeRuntimeMessageChunk>['nextState']

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

// Keep the reader's trace useful without retaining raw tool arguments,
// intermediate results, debug traces or backend failures in the transcript.
function readerStep(
  { event, data }: INodeEvent,
  failureText: string,
): INodeEvent | undefined {
  // A reader sees that a tool is at work and how it ended, never its arguments.
  if (isRuntimeToolEvent(event)) return readerToolEvent({ event, data })
  if (
    event !== 'node_started' &&
    event !== 'node_finished' &&
    event !== 'workflow_finished'
  )
    return
  const { component_id, component_name, component_type, elapsed_time } = data
  return {
    event,
    data: {
      ...(typeof component_id === 'string' && { component_id }),
      ...(typeof component_name === 'string' && { component_name }),
      ...(typeof component_type === 'string' && { component_type }),
      ...(typeof elapsed_time === 'number' && { elapsed_time }),
      ...(runtimeStepError(data) && { error: failureText }),
    },
  }
}

/** What one frame of a run means for the answer row and for the run. */
export interface RuntimeEventStep {
  /** How the answer row changes; absent when the frame leaves it as it is. */
  change?: RuntimeMessageChange
  /** The run failed, with the text to show for it. */
  failure?: string
  /**
   * Streamed text, which may be drawn with the next frame. Every other
   * change ends or interrupts the answer and is drawn at once.
   */
  streamed: boolean
}

export interface RuntimeEventReducer {
  /**
   * `failureText` is shown in place of the backend's own error text.
   * Published and shared runs pass it, so backend detail never reaches a
   * reader, and an `error` event without a code fails the run as well. The
   * editor's draft runs leave it out: their author sees what the backend said.
   */
  reduce: (
    assistantId: string,
    event: NormalizedRuntimeEvent,
    failureText?: string,
  ) => RuntimeEventStep
  /** Forgets the text gathered so far, for a new run or another conversation. */
  reset: () => void
}

/**
 * The one reading of an Agent run's events, shared by the editor's run panel,
 * the Agent session page and the share and widget pages. A surface owns its
 * request, its stop and its status; this owns what a frame does to the answer.
 */
export function createRuntimeEventReducer(): RuntimeEventReducer {
  let answers: Record<string, AnswerState> = {}

  return {
    reset() {
      answers = {}
    },
    reduce(assistantId, event, failureText) {
      const changes: RuntimeMessageChange[] = []
      const { logEvent, outputContent: output } = event
      const reader = failureText !== undefined
      const reported =
        event.errorMessage ||
        (event.event === 'workflow_finished'
          ? runtimeStepError(event.data)
          : undefined)
      const failure = reported
        ? (failureText ?? reported)
        : event.event === 'error'
          ? failureText
          : undefined

      // A terminal error contributes exactly one safe failure step below.
      const trace =
        logEvent &&
        (reader
          ? failure
            ? undefined
            : readerStep(logEvent, failureText)
          : logEvent)
      if (trace && shouldStoreRuntimeThoughtEvent(trace.event, trace.data))
        changes.push((message) => ({
          ...message,
          logEvents: [
            ...(message.logEvents || []),
            { event: trace.event, data: trace.data },
          ],
        }))

      // Interim node outputs belong to the editor. A published answer comes
      // from message events or the final workflow output.
      if (!reader && event.event === 'node_finished' && output)
        changes.push((message) => ({
          ...message,
          content: message.content || output,
        }))

      if (failure) {
        // A successful sibling's preview is not the answer to a failed run.
        // Only keep text actually streamed by Message before the error.
        const content = answers[assistantId]?.content || failure
        changes.push((message) => ({
          ...message,
          content,
          error: failure,
          // A reader who is not shown the backend's text still gets a failed step.
          ...(failureText
            ? {
                logEvents: [
                  ...(message.logEvents || []),
                  { event: 'error', data: { error: failure } },
                ],
              }
            : {}),
          isStreaming: false,
        }))
      } else if (event.event === 'a2ui_command') {
        changes.push((message) => ({
          ...message,
          content: message.content || '',
          xCardCommands: [
            ...(message.xCardCommands || []),
            ...(event.xCardCommands || []),
          ],
          xCardSurfaceIds: mergeSurfaceIds(
            message.xCardSurfaceIds,
            event.xCardSurfaceIds,
          ),
          xCardStatus: event.xCardStatus || message.xCardStatus,
        }))
      } else if (event.event === 'message') {
        // The text is gathered as frames arrive, not when the row is drawn.
        const answer = consumeRuntimeMessageChunk(
          answers[assistantId],
          event.data,
        ).nextState
        answers[assistantId] = answer
        changes.push((message) => ({
          ...message,
          content: answer.content,
          thinking: answer.thinking,
          isStreaming: true,
        }))
      } else if (event.event === 'message_end') {
        changes.push((message) => completeRuntimeMessage(message, event.data))
      } else if (event.event === 'workflow_finished') {
        const outputs =
          isRecord(event.data) && isRecord(event.data.outputs)
            ? event.data.outputs
            : undefined
        changes.push((message) => ({
          ...message,
          files: mergeRuntimeAttachments(
            message.files,
            outputs?.attachment,
            outputs?.downloads,
          ),
          content: message.content || output || '',
          isStreaming: false,
        }))
      } else if (event.event === 'user_inputs') {
        const payload = isRecord(event.data) ? event.data : {}
        changes.push((message) => applyRuntimeUserInputs(message, payload))
      }

      return step(
        event,
        changes,
        failure,
        event.event === 'message' && !failure,
      )
    },
  }
}

function step(
  event: NormalizedRuntimeEvent,
  changes: RuntimeMessageChange[],
  failure: string | undefined,
  streamed: boolean,
): RuntimeEventStep {
  if (!changes.length) return { failure, streamed }
  return {
    failure,
    streamed,
    // Every change also records which server message and task it belongs to.
    change: (message) => {
      const next = changes.reduce((row, change) => change(row), message)
      return {
        ...next,
        messageId: event.messageId || next.messageId,
        taskId: event.taskId || next.taskId,
      }
    },
  }
}
