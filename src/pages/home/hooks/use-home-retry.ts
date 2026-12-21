import { useCallback, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/lib/toast'
import type { ChatMessage } from '../types'
import type { HomeContextSelection, HomeTurnFile } from '../utils/home-context'

export interface HomeSendOptions {
  /** Replace the last answer: the server swaps its stored history too. */
  regenerate?: boolean
  methods?: ChatMessage['methods']
}

type Send = (
  inputValue: string,
  files?: readonly HomeTurnFile[],
  options?: HomeSendOptions,
) => Promise<void> | false

type AttachmentScope = Pick<
  HomeContextSelection,
  'selectedModelId' | 'selectedMCPIds'
> & {
  identity: string
}

/** A retry may reuse upload IDs only with the same account and destinations. */
function retryFiles(
  { contextManifest: snapshot }: ChatMessage,
  scope?: AttachmentScope,
): HomeTurnFile[] | null {
  if (!snapshot) return []
  const files = snapshot.resources.filter(({ kind }) => kind === 'file')
  if (!files.length) return []
  if (
    !scope ||
    snapshot.stage !== 'submitted' ||
    snapshot.scope.identity !== scope.identity ||
    files.some(({ availability }) => availability !== 'ready') ||
    !snapshot.resources.some(
      ({ kind, id, origin }) =>
        kind === 'model' && origin === 'turn' && id === scope.selectedModelId,
    )
  )
    return null
  const tools = snapshot.resources.filter(({ kind }) => kind === 'tool')
  const current = new Set(scope.selectedMCPIds)
  if (current.size !== tools.length || tools.some(({ id }) => !current.has(id)))
    return null
  return files.map(({ id, label }) => ({ id, name: label }))
}

/**
 * Asks the last question again in place of an answer that failed or was cut
 * off: the failed question and answer leave the thread and the same question
 * is sent with the history before it. App conversations regenerate on the
 * server (branch history); direct model chats resend the same history.
 * Only the newest answer can be retried, and a rejected send restores it.
 */
export function useHomeRetry({
  messagesRef,
  updateMessages,
  send,
  attachmentScope,
}: {
  messagesRef: RefObject<ChatMessage[]>
  updateMessages: (messages: ChatMessage[]) => void
  send: Send
  attachmentScope?: AttachmentScope
}) {
  const { t } = useTranslation()
  return useCallback(
    (assistantId: string): boolean => {
      const messages = messagesRef.current
      const answer = messages.findIndex((message) => message.id === assistantId)
      if (answer !== messages.length - 1) return false
      const question = messages.findLastIndex(
        (message, index) => index < answer && message.role === 'user',
      )
      if (question < 0) return false
      if (messages[question].methods?.length) {
        toast.error(t('skills.use.again'))
        return false
      }
      const files = retryFiles(messages[question], attachmentScope)
      if (!files) {
        toast.error(t('home.attachments.retryScopeChanged'))
        return false
      }
      updateMessages(messages.slice(0, question))
      const accepted = send(messages[question].content, files, {
        regenerate: true,
      })
      if (accepted === false) updateMessages(messages)
      return accepted !== false
    },
    [messagesRef, updateMessages, send, attachmentScope, t],
  )
}
