import type {
  Outcomes,
  RunAccepted,
  RunCancelled,
  RunCancelRequested,
  RunCompleted,
  RunEventEnvelope,
  RunFailed,
  RunInterrupted,
  RunQueued,
  RunStarted,
  RunStatus,
  InteractionRequired,
  InteractionSubmitted,
  MessageSnapshot,
  Waiting,
} from './contract.generated'

export type KnownRunEvent =
  | RunAccepted
  | RunQueued
  | RunStarted
  | InteractionRequired
  | InteractionSubmitted
  | MessageSnapshot
  | RunCompleted
  | RunFailed
  | RunInterrupted
  | RunCancelRequested
  | RunCancelled

/** What the events so far say about one run. Nothing here is guessed. */
export interface RunProjection {
  /** The last number that was applied. The next one has to follow it. */
  cursor: number
  status: RunStatus | null
  /** What a person has to do before it goes on. */
  waiting: Waiting | null
  answer: string | null
  /** The history was erased, so there was an answer that nobody can see. */
  redacted: boolean
  /** A stable reason for an end that is not a success. */
  code: string | null
  outcomes: Outcomes | null
  acceptedAt: string | null
  endedAt: string | null
}

export const emptyProjection: RunProjection = {
  cursor: 0,
  status: null,
  waiting: null,
  answer: null,
  redacted: false,
  code: null,
  outcomes: null,
  acceptedAt: null,
  endedAt: null,
}

const TERMINAL: ReadonlySet<RunStatus> = new Set<RunStatus>([
  'completed',
  'failed',
  'cancelled',
  'interrupted',
])
export const isTerminal = (status: RunStatus | null | undefined): boolean =>
  Boolean(status && TERMINAL.has(status))

/** An event is missing, so what follows cannot be shown. */
export class EventGap extends Error {
  constructor(expected: number, found: number) {
    super(`Expected event ${expected} and found ${found}`)
    this.name = 'EventGap'
  }
}

function known(event: KnownRunEvent): Partial<RunProjection> {
  switch (event.type) {
    case 'run.accepted':
      return { status: 'accepted', acceptedAt: event.created_at }
    case 'run.queued':
      return { status: 'queued' }
    case 'run.started':
      return { status: 'running', waiting: null }
    case 'interaction.required':
      return { status: 'waiting_input', waiting: event.data }
    case 'interaction.submitted':
      return { status: 'queued', waiting: null }
    case 'message.snapshot':
      return {
        answer: event.data.parts?.map((part) => part.text).join('\n\n') ?? null,
        redacted: Boolean(event.data.redacted),
      }
    case 'run.cancel_requested':
      return { status: 'cancel_requested', waiting: null }
    case 'run.completed':
      return { status: 'completed' }
    case 'run.failed':
      return { status: 'failed', code: event.data.code }
    case 'run.interrupted':
      return {
        status: 'interrupted',
        code: event.data.code,
        outcomes: event.data.actions ?? null,
      }
    case 'run.cancelled':
      return { status: 'cancelled', outcomes: event.data.actions ?? null }
    default:
      // A newer server says more than this page understands. It still counts.
      return {}
  }
}

/** Repeated events change nothing, and one that skips a number is refused. */
export function applyEvent(
  state: RunProjection,
  event: RunEventEnvelope,
): RunProjection {
  if (event.seq <= state.cursor) return state
  if (event.seq !== state.cursor + 1)
    throw new EventGap(state.cursor + 1, event.seq)
  const changes = known(event as KnownRunEvent)
  const ended = isTerminal(changes.status)
  return {
    ...state,
    ...changes,
    ...(ended ? { waiting: null, endedAt: event.created_at } : {}),
    cursor: event.seq,
  }
}
