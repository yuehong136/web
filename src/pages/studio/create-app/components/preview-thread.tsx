import { memo, useCallback, useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ChatBubbleLoading } from '@/components/chat/ChatBubbleLoading'
import { MessageActionsFooter } from '@/components/chat/MessageActionsFooter'
import {
  getAppChatMessageParts,
  type AppChatIdentity,
} from '@/components/chat/app-chat-message'
import {
  TranscriptList,
  TranscriptRow,
} from '@/components/chat/chat-transcript'
import {
  useTranscript,
  useTranscriptIds,
  useTranscriptMessage,
  type TranscriptState,
} from '@/lib/chat/transcript-store'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import type { ModelIdentitySnapshot } from '@/lib/model-identity'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import type { PreviewTranscript } from '../hooks/use-create-app-preview'
import type { PreviewMessage } from '../types'
import { findLastAnswer } from '../utils'
import { PreviewAnswer } from './preview-answer'

type ViewReference = (
  chunk: ReferenceChunk,
  references: ReferenceChunk[],
) => void

export interface PreviewThreadProps {
  transcript: PreviewTranscript
  app?: AppChatIdentity
  /** Regenerating needs the saved draft to be the one under test. */
  canRegenerate: boolean
  onRegenerate: () => void
  onViewReference: ViewReference
}

// An id, not the message: a chunk that only grows the answer's text keeps it.
const selectLastAnswerId = (state: TranscriptState<PreviewMessage>) =>
  findLastAnswer(state.messages)?.id

const NO_IDENTITY: ModelIdentitySnapshot = {}

/**
 * Studio's test chat in the shared thread look, speaking as the app: its
 * avatar beside answers and the model above them. The opening message has
 * no actions; only the latest answer can be regenerated.
 *
 * The list follows the message ids and every row its own message, with props
 * that stay the same while another row changes: a streamed chunk renders the
 * answer being written and nothing else, and rows away from the view skip
 * rendering.
 */
export const PreviewThread = memo(function PreviewThread({
  transcript,
  app,
  canRegenerate,
  onRegenerate,
  onViewReference,
}: PreviewThreadProps) {
  const ids = useTranscriptIds(transcript)
  const lastAnswer = useTranscript(transcript, selectLastAnswerId)
  // The pane's handlers can be new on any render of the editor; rows get ones
  // that never change and call the latest.
  const handlers = useRef({ onRegenerate, onViewReference })
  useEffect(() => {
    handlers.current = { onRegenerate, onViewReference }
  })
  const regenerate = useCallback(() => handlers.current.onRegenerate(), [])
  const viewReference = useCallback<ViewReference>(
    (chunk, references) => handlers.current.onViewReference(chunk, references),
    [],
  )
  return (
    <TranscriptList skipOffscreen>
      {ids.map((id) => {
        const latest = id === lastAnswer
        return (
          <PreviewMessageRow
            key={id}
            id={id}
            transcript={transcript}
            app={app}
            latest={latest}
            canRegenerate={canRegenerate && latest}
            onRegenerate={regenerate}
            onViewReference={viewReference}
          />
        )
      })}
    </TranscriptList>
  )
})

interface PreviewRowProps {
  id: string
  app?: AppChatIdentity
  /** The newest answer: it keeps its actions visible. */
  latest: boolean
  canRegenerate: boolean
  onRegenerate: () => void
  onViewReference: ViewReference
}

const PreviewMessageRow = memo(function PreviewMessageRow({
  transcript,
  ...row
}: PreviewRowProps & { transcript: PreviewTranscript }) {
  const message = useTranscriptMessage(transcript, row.id)
  if (!message) return null
  return message.role === 'user' ? (
    <PreviewQuestionRow message={message} app={row.app} />
  ) : (
    <PreviewAnswerRow message={message} {...row} />
  )
})

function PreviewQuestionRow({
  message,
  app,
}: Pick<PreviewRowProps, 'app'> & { message: PreviewMessage }) {
  const { avatar } = useMemo(() => getAppChatMessageParts('user', app), [app])
  return (
    <TranscriptRow
      id={message.id}
      from="user"
      avatar={avatar}
      body={message.content}
    />
  )
}

function PreviewAnswerRow({
  message,
  app,
  latest,
  canRegenerate,
  onRegenerate,
  onViewReference,
}: Omit<PreviewRowProps, 'id'> & { message: PreviewMessage }) {
  const { t } = useTranslation()
  const {
    id,
    content,
    thinking,
    references,
    modelIdentity,
    runPhase = 'completed',
  } = message
  const active = runPhase === 'running'
  const { avatar, header } = useMemo(
    () =>
      getAppChatMessageParts('assistant', app, modelIdentity ?? NO_IDENTITY),
    [app, modelIdentity],
  )
  // Dots only until the first answer or reasoning text arrives.
  const waiting = active && !content && !thinking
  const body = useMemo(
    () => (
      <>
        {header}
        {waiting ? (
          <ChatBubbleLoading />
        ) : (
          <PreviewAnswer
            content={content}
            thinking={thinking}
            messageId={id}
            references={references}
            isStreaming={active}
            runPhase={runPhase}
            onViewReference={onViewReference}
          />
        )}
      </>
    ),
    [
      header,
      waiting,
      content,
      thinking,
      id,
      references,
      active,
      runPhase,
      onViewReference,
    ],
  )
  // The opening message is the app's own text, not an answer to act on.
  const acted = !active && Boolean(content) && !id.startsWith('prologue-')
  const actions = useMemo(
    () =>
      acted ? (
        <MessageActionsFooter
          className="flex"
          content={content}
          answerId={id}
          showFeedback={false}
          showRegenerate={canRegenerate}
          onRegenerate={onRegenerate}
          onCopy={() =>
            void copyToClipboardWithFeedback(
              content,
              t('common.copied'),
              t('common.copyFailed'),
            )
          }
        />
      ) : undefined,
    [acted, id, content, canRegenerate, onRegenerate, t],
  )
  return (
    <TranscriptRow
      id={id}
      from="assistant"
      phase={active ? 'running' : undefined}
      avatar={avatar}
      body={body}
      actions={actions}
      persistent={latest}
    />
  )
}
