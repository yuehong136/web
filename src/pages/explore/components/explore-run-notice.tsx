import { useTranslation } from 'react-i18next'
import {
  AnswerRecoveryActions,
  ChatAnswerStatus,
} from '@/components/patterns/chat/chat-answer-status'
import {
  unfinishedAnswerKey,
  type AnswerStatusKind,
} from '@/lib/chat/answer-status'
import { getRunPhaseNotice, type RunPhase } from '@/lib/streaming'

/** Explore records run phases, not error categories; map them for tone. */
const PHASE_KIND: Partial<Record<RunPhase, AnswerStatusKind>> = {
  failed: 'failed',
  interrupted: 'unconfirmed',
  locallyStopped: 'stopped',
  serverCancelled: 'stopped',
  cancelRequested: 'stopped',
}

export const runPhaseKind = (phase: RunPhase) => PHASE_KIND[phase]

/**
 * Why an Explore answer did not finish, in the same notice Home uses, with
 * a retry that regenerates the answer once the run has ended.
 */
export function ExploreRunNotice({
  phase,
  partial = false,
  inApp = false,
  onRetry,
}: {
  phase?: RunPhase
  /** Some of the answer had arrived. */
  partial?: boolean
  /** The answer belongs to an app conversation, which keeps finished ones. */
  inApp?: boolean
  onRetry?: () => void
}) {
  const { t } = useTranslation()
  const key = phase ? getRunPhaseNotice(phase) : null
  const kind = phase && runPhaseKind(phase)
  if (!key || !kind) return null
  const waiting = phase === 'cancelRequested'
  return (
    <div data-run-notice={phase}>
      <ChatAnswerStatus
        kind={kind}
        title={t(key)}
        detail={partial && !waiting ? t(unfinishedAnswerKey(inApp)) : undefined}
        actions={
          onRetry && !waiting ? (
            <AnswerRecoveryActions kind={kind} onRetry={onRetry} />
          ) : undefined
        }
      />
    </div>
  )
}
