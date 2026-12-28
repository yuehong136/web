import { lazyPanel } from '@/components/ui/lazy-panel'
import { memo, useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  TranscriptList,
  TranscriptRow,
} from '@/components/chat/chat-transcript'
import {
  MessageParts,
  type MessagePartsProps,
} from '@/components/chat/message-parts'
import { SessionTurnActions } from '@/components/chat/session-turn-actions'
import { MessageActionsFooter } from '@/components/chat/MessageActionsFooter'
import { useQuestionEdit } from '@/components/chat/question-editor'
import { QuestionScope } from '@/components/chat/document-scope-chips'
import { QuestionText } from '@/components/chat/question-text'
import type { useFetchMyLLMs } from '@/hooks/use-llm-request'
import {
  useTranscript,
  useTranscriptIds,
  useTranscriptMessage,
  type TranscriptState,
  type TranscriptStore,
} from '@/lib/chat/transcript-store'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import { createTimelineNodesFromToolCalls } from '@/lib/streaming'
import { extractThinkContent } from '@/utils/think-utils'
import { AnswerStatusNotice } from './answer-status-notice'
import { ChatImageAnswer } from './chat-image-answer'
import { getHomeMessagePhase } from '../utils/answer-status'
import { homeMessageIdentity } from '../utils/model-identity'
import type { ChatMessage } from '../types'

type ModelProviders = ReturnType<typeof useFetchMyLLMs>['myLLMs']

interface HomeTranscriptProps {
  transcript: TranscriptStore<ChatMessage>
  isStreaming: boolean
  providers: ModelProviders
  /** The direct model chat answers as the product; an app speaks as itself. */
  brand: boolean
  onViewReference: MessagePartsProps['onViewReference']
  /**
   * Asks the last question again in place of its answer, or an edited version
   * of it. Returns false when that was not accepted.
   */
  onRetry?: (assistantId: string, edited?: string) => boolean
}

/**
 * The newest question, when it can be asked again: its answer closes the
 * thread, and neither an image nor a choice of skills belongs to the pair.
 */
const selectRepeatable = ({
  messages,
}: TranscriptState<ChatMessage>): string | undefined => {
  const question = messages.at(-2)
  const answer = messages.at(-1)
  return question?.role === 'user' &&
    !question.methods?.length &&
    answer?.role === 'assistant' &&
    !answer.generatedImages
    ? question.id
    : undefined
}

/**
 * Home's thread. The list follows the message ids and every row its own
 * message, with props that stay the same while another row changes: a
 * streamed chunk renders the answer being written and nothing else.
 */
export const HomeTranscript = memo(function HomeTranscript({
  transcript,
  isStreaming,
  providers,
  brand,
  onViewReference,
  onRetry,
}: HomeTranscriptProps) {
  const ids = useTranscriptIds(transcript)
  const lastRole = useTranscript(
    transcript,
    (state) => state.messages.at(-1)?.role,
  )
  const lastAnswer = useTranscript(
    transcript,
    (state) =>
      state.messages.findLast((message) => message.role === 'assistant')?.id,
  )
  const repeatable = useTranscript(transcript, selectRepeatable)
  const lastId = ids.at(-1)
  const editQuestion = useCallback(
    (text: string) => Boolean(lastId && onRetry?.(lastId, text)),
    [lastId, onRetry],
  )
  return (
    <TranscriptList skipOffscreen>
      {ids.map((id) => (
        <HomeMessageRow
          key={id}
          id={id}
          transcript={transcript}
          active={isStreaming && id === lastId && lastRole === 'assistant'}
          persistent={id === lastAnswer}
          providers={providers}
          brand={brand}
          onViewReference={onViewReference}
          onRetry={id === lastId && !isStreaming ? onRetry : undefined}
          repeatable={repeatable !== undefined}
          onEdit={
            id === repeatable && onRetry && !isStreaming
              ? editQuestion
              : undefined
          }
        />
      ))}
    </TranscriptList>
  )
})

interface HomeMessageRowProps extends Omit<HomeTranscriptProps, 'isStreaming'> {
  id: string
  /** This answer is the one being generated. */
  active: boolean
  persistent: boolean
  /** The newest pair can be asked again. */
  repeatable: boolean
  /** On the newest question only. */
  onEdit?: (text: string) => boolean
}

const HomeMessageRow = memo(function HomeMessageRow({
  id,
  transcript,
  onEdit,
  ...row
}: HomeMessageRowProps) {
  const message = useTranscriptMessage(transcript, id)
  if (!message) return null
  return message.role === 'user' ? (
    <HomeQuestionRow message={message} onEdit={onEdit} />
  ) : (
    <HomeAnswerRow message={message} {...row} />
  )
})

function useCopy(text: string) {
  const { t } = useTranslation()
  return useCallback(
    () =>
      void copyToClipboardWithFeedback(
        text,
        t('common.copied'),
        t('common.copyFailed'),
      ),
    [text, t],
  )
}

const MethodStamp = lazyPanel(async () => ({
  default: (await import('./home-methods')).MethodStamp,
}))
function HomeQuestionRow({
  message,
  onEdit,
}: {
  message: ChatMessage
  onEdit?: (text: string) => boolean
}) {
  // Both messages keep the same immutable snapshot. Expose it once with
  // the answer's model attribution, even when generation is interrupted.
  const { id, content } = message
  const copy = useCopy(content)
  const { button, editor } = useQuestionEdit(content, onEdit)
  const actions = useMemo(
    () =>
      content.trim() ? (
        <>
          <MessageActionsFooter
            className="flex"
            content={content}
            onCopy={copy}
            showTTS={false}
            showRegenerate={false}
            showFeedback={false}
          />
          {button}
        </>
      ) : undefined,
    [content, copy, button],
  )
  return (
    <TranscriptRow
      id={id}
      from="user"
      body={
        <>
          {editor ?? mContent(message)}
          <QuestionScope docIds={message.docIds} />
        </>
      }
      actions={editor ? undefined : actions}
    />
  )
}

function mContent(message: ChatMessage) {
  const question = <QuestionText content={message.content} />
  return message.methods?.length ? (
    <>
      {question}
      <MethodStamp message={message} />
    </>
  ) : (
    question
  )
}
function HomeAnswerRow({
  message,
  active,
  persistent,
  providers,
  brand,
  onViewReference,
  onRetry,
  repeatable,
}: Omit<HomeMessageRowProps, 'id' | 'transcript' | 'onEdit'> & {
  message: ChatMessage
}) {
  const {
    id,
    content,
    thinking,
    references,
    contextManifest,
    modelIdentity,
    timestamp,
    timelineNodes,
    parsedToolCalls,
    status,
  } = message
  const phase = getHomeMessagePhase(message, active)
  const text = useMemo(
    () => extractThinkContent(content).mainContent,
    [content],
  )
  const copy = useCopy(text)
  const steps = useMemo(
    () =>
      timelineNodes?.length
        ? timelineNodes
        : parsedToolCalls?.length
          ? createTimelineNodesFromToolCalls(parsedToolCalls)
          : undefined,
    [timelineNodes, parsedToolCalls],
  )
  const run = useMemo(() => ({ phase, steps }), [phase, steps])
  // Every answer names its model with the provider logo, then the time.
  const identity = useMemo(
    () => ({
      ...homeMessageIdentity(contextManifest, providers, modelIdentity),
      time: timestamp,
      speaker: brand ? ('brand' as const) : undefined,
    }),
    [contextManifest, providers, modelIdentity, timestamp, brand],
  )
  const inApp = Boolean(message.turn)
  const notice = useMemo(
    () => (
      <AnswerStatusNotice
        status={status}
        inApp={inApp}
        onRetry={onRetry ? () => onRetry(id) : undefined}
      />
    ),
    [status, inApp, onRetry, id],
  )
  const body = useMemo(
    () => (
      <MessageParts
        content={content}
        thinking={thinking}
        messageId={id}
        references={references}
        contextManifest={contextManifest}
        run={run}
        notice={notice}
        onViewReference={onViewReference}
        identity={identity}
      />
    ),
    [
      content,
      thinking,
      id,
      references,
      contextManifest,
      run,
      notice,
      onViewReference,
      identity,
    ],
  )
  const actions = useMemo(
    () =>
      !active && text.trim() ? (
        <>
          <MessageActionsFooter
            className="flex"
            content={text}
            answerId={id}
            onCopy={copy}
            showTTS
            // A failed answer offers its retry in the notice above.
            showRegenerate={repeatable && !status}
            onRegenerate={onRetry && (() => onRetry(id))}
            showFeedback={false}
          />
          {message.turn &&
            (!phase || phase === 'completed') &&
            !message.generatedImages && (
              <SessionTurnActions turn={message.turn} messageId={id} />
            )}
        </>
      ) : undefined,
    [
      active,
      text,
      copy,
      message.turn,
      id,
      message.generatedImages,
      phase,
      status,
      repeatable,
      onRetry,
    ],
  )
  return (
    <TranscriptRow
      id={id}
      from="assistant"
      phase={phase}
      body={
        message.generatedImages ? (
          <ChatImageAnswer id={id} images={message.generatedImages} />
        ) : (
          body
        )
      }
      actions={message.generatedImages ? undefined : actions}
      persistent={persistent}
    />
  )
}
