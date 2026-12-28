import { useEffect } from 'react'
import type { TurnOptions } from '@/lib/chat/document-scope'
import { useMessageQueue } from '@/lib/chat/message-queue'
import { reopenQuestion, withQuote } from '@/lib/chat/quoted-question'
import type { ExploreConversation } from './use-explore-conversation'
import type { useExploreDraft } from './use-explore-draft'
import type { ExploreSend } from './use-explore-send'

/** The conversation's queue, filled from the page's draft and handed back to it. */
export function useExploreQueue({
  conversation,
  send,
  draft: { draft, quote, setQuote },
  blocked,
}: {
  conversation: ExploreConversation
  send: ExploreSend
  draft: Pick<
    ReturnType<typeof useExploreDraft>,
    'draft' | 'quote' | 'setQuote'
  >
  /** Something else is writing to the conversation. */
  blocked: boolean
}) {
  const { queue, ended, isStreaming, abortChat } = conversation
  const waiting = useMessageQueue(queue)
  useEffect(() => {
    queue.connect({
      send: (text, options) => !blocked && send(text, options),
      isRunning: () => isStreaming,
      stop: abortChat,
    })
  }, [queue, send, blocked, isStreaming, abortChat])
  // After the commit that ended the answer, so that the next question is sent
  // with what that answer changed, such as the id of a new conversation.
  useEffect(() => {
    if (ended) queue.advance(ended.phase === 'completed')
  }, [queue, ended])

  return {
    ...waiting,
    addDraft: (text: string, options: TurnOptions) => {
      queue.add(withQuote(quote, text.trim()), options)
      draft.setState('', true)
      setQuote('')
    },
    /**
     * What is being written stays, after the message that comes back.
     * Returns what was chosen with it.
     */
    editInDraft: (id: string) => {
      const message = queue.take(id)
      if (!message) return undefined
      const reopened = reopenQuestion(message.text, {
        quote,
        text: draft.getState(),
      })
      draft.setState(reopened.text, true)
      setQuote(reopened.quote)
      return message.options
    },
  }
}
