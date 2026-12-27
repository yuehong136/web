import { useEffect, useState } from 'react'
import { useTranscript } from '@/lib/chat/transcript-store'
import { createTabGuard } from '@/lib/tab-guard'
import type { ExploreConversation } from './use-explore-conversation'

/**
 * Has the browser ask before a reload or a closed tab would lose something:
 * the service keeps complete answers in the conversations of an app, and
 * nothing else.
 */
export function useExploreCloseGuard({
  transcript,
  activeConversationKey,
  isStreaming,
}: ExploreConversation) {
  const [ask] = useState(createTabGuard)
  const isEmpty = useTranscript(transcript, ({ ids }) => ids.length === 0)
  const wouldLose = isStreaming || (!activeConversationKey && !isEmpty)
  useEffect(() => {
    ask(wouldLose)
    return () => ask(false)
  }, [ask, wouldLose])
}
