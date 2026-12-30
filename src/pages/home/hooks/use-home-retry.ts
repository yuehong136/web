import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { TranscriptStore } from '@/lib/chat/transcript-store'
import { toast } from '@/lib/toast'
import type { HomeSendOptions } from '../session/send-turn'
import type { ChatMessage } from '../types'
import type { HomeContextSelection, HomeTurnFile } from '../utils/home-context'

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
 * Asks the last question again in place of its answer: one that failed or was
 * cut off, one the reader wants written anew, or one whose question was
 * edited. The pair leaves the thread and the question is sent with the history
 * before it. App conversations regenerate on the server (branch history);
 * direct model chats resend the same history. Only the newest answer can be
 * replaced. A rejected send restores it, and so does a new attempt at a
 * finished answer that does not complete.
 */
export function useHomeRetry({
  transcript,
  send,
  attachmentScope,
}: {
  transcript: Pick<TranscriptStore<ChatMessage>, 'getMessages' | 'setMessages'>
  send: Send
  attachmentScope?: AttachmentScope
}) {
  const { t } = useTranslation()
  return useCallback(
    (assistantId: string, edited?: string): boolean => {
      const messages = transcript.getMessages()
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
      const { status, content } = messages[answer]
      const asked = messages[question].content
      const text = edited ?? asked
      transcript.setMessages(messages.slice(0, question))
      const accepted = send(text, files, {
        regenerate: true,
        questionId: messages[question].id,
        thinkingMode: messages[question].thinkingMode,
        retrievalDepth: messages[question].retrievalDepth,
        docIds: messages[question].docIds,
        // An unchanged question is only asked again.
        ...(text !== asked
          ? { edited: true }
          : !status && content.trim()
            ? { restore: messages }
            : {}),
      })
      if (accepted === false) transcript.setMessages(messages)
      return accepted !== false
    },
    [transcript, send, attachmentScope, t],
  )
}
