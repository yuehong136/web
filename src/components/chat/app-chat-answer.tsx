import { useMemo } from 'react'
import { MessageParts, type MessagePartsProps } from './message-parts'
import type { RunPhase } from '@/lib/streaming'

/** Existing application consumers keep their protocol-specific streaming flag. */
export interface AppChatAnswerProps extends Omit<MessagePartsProps, 'run'> {
  isStreaming: boolean
  runPhase?: RunPhase
}
export function AppChatAnswer({
  isStreaming,
  runPhase,
  ...props
}: AppChatAnswerProps) {
  const phase = runPhase ?? (isStreaming ? 'running' : undefined)
  // The same object while the phase is the same, so the memoised answer is
  // skipped when its caller renders for another reason.
  const run = useMemo(() => ({ phase }), [phase])
  return <MessageParts {...props} run={run} />
}
