import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChatBubbleLoading } from '@/components/chat/ChatBubbleLoading'
import { SessionTurnActions } from '@/components/chat/session-turn-actions'
import { MessageActionsFooter } from '@/components/chat/MessageActionsFooter'
import { AnswerSelection } from '@/components/chat/answer-selection'
import { useQuestionEdit } from '@/components/chat/question-editor'
import { QuestionScope } from '@/components/chat/document-scope-chips'
import { QuestionText } from '@/components/chat/question-text'
import {
  TranscriptList,
  TranscriptRow,
} from '@/components/chat/chat-transcript'
import {
  TurnRail,
  sameTurns,
  type ThreadTurn,
} from '@/components/chat/turn-rail'
import { ChatScrollViewport } from '@/components/patterns/chat/chat-scroll-viewport'
import { splitQuote } from '@/lib/chat/quoted-question'
import {
  stableSelector,
  useTranscript,
  useTranscriptIds,
  useTranscriptMessage,
  type TranscriptState,
} from '@/lib/chat/transcript-store'
import type { ModelIdentitySnapshot } from '@/lib/model-identity'
import { ExploreChatAnswer } from './explore-chat-answer'
import { ExploreRunNotice } from './explore-run-notice'
import { ExploreMessageAttachments } from './message-attachments'
import type {
  ExploreMessage,
  ExploreTranscript,
} from '../hooks/use-explore-conversation'

export interface ExploreThreadProps {
  transcript: ExploreTranscript
  isStreaming: boolean
  onCopy: (content: string) => void
  onRegenerate: (assistantIndex: number) => void
  /** Asks the newest question again in new words; false when refused. */
  onEdit?: (text: string) => boolean
  /** Takes text selected in an answer as the quote of the next question. */
  onQuote?: (text: string) => void
}

type ExploreTranscriptState = TranscriptState<ExploreMessage>

// What the turn rail, the scroll anchor and the rows' flags read from the
// thread. Each keeps its value while a chunk only grows the answer's text, so
// nothing around the answer being written renders per chunk.
const selectTurns = (state: ExploreTranscriptState): ThreadTurn[] =>
  state.messages.flatMap((message, index) =>
    message.role === 'user'
      ? [
          {
            id: state.ids[index],
            question: splitQuote(message.content).question,
          },
        ]
      : [],
  )
const selectLastAnswer = (state: ExploreTranscriptState) =>
  state.ids[
    state.messages.findLastIndex((message) => message.role === 'assistant')
  ]

/** Answers to a question. The app's opening message is not one. */
const selectAnswers = (state: ExploreTranscriptState) =>
  state.ids.filter(
    (_, index) =>
      state.messages[index].role === 'assistant' &&
      state.messages[index - 1]?.role === 'user',
  )
const sameIds = (previous: string[], next: string[]) =>
  previous.length === next.length &&
  previous.every((id, index) => id === next[index])

const NO_IDENTITY: ModelIdentitySnapshot = {}

/**
 * Explore's thread, the same as Home's: one reading column, no avatars, the
 * model (logo and name) above each answer, actions under it (only the latest
 * keeps them visible). A sent question is anchored near the top while its
 * answer streams in below.
 *
 * The list follows the row keys and every row its own message, with props
 * that stay the same while another row changes: a streamed chunk renders the
 * answer being written and nothing else, and typing in the composer renders
 * no row at all.
 */
export const ExploreThread = memo(function ExploreThread({
  transcript,
  isStreaming,
  onCopy,
  onRegenerate,
  onEdit,
  onQuote,
}: ExploreThreadProps) {
  const root = useRef<HTMLDivElement>(null)
  const ids = useTranscriptIds(transcript)
  const lastAnswer = useTranscript(transcript, selectLastAnswer)
  const [turnsOf] = useState(() => stableSelector(selectTurns, sameTurns))
  const turns = useTranscript(transcript, turnsOf)
  const [answersOf] = useState(() => stableSelector(selectAnswers, sameIds))
  const answers = useTranscript(transcript, answersOf)
  // The page's handlers are new on every render of the page (a key press
  // included); rows get ones that never change and call the latest.
  const handlers = useRef({ onCopy, onRegenerate, onEdit })
  useEffect(() => {
    handlers.current = { onCopy, onRegenerate, onEdit }
  })
  const copy = useCallback(
    (content: string) => handlers.current.onCopy(content),
    [],
  )
  const regenerate = useCallback(
    (id: string) => {
      const index = transcript.shown.getState().ids.indexOf(id)
      if (index >= 0) handlers.current.onRegenerate(index)
    },
    [transcript],
  )
  const edit = useCallback(
    (text: string) => handlers.current.onEdit?.(text) ?? false,
    [],
  )
  // The newest question, once the answer that closes the thread is written.
  const editable =
    onEdit && !isStreaming && answers.at(-1) === ids.at(-1)
      ? ids.at(-2)
      : undefined
  return (
    <div
      ref={root}
      className="explore-chat-area app-chat-area relative flex h-full min-h-0 flex-col"
    >
      <ChatScrollViewport
        anchorKey={turns.at(-1)?.id}
        isStreaming={isStreaming}
        className="px-space-md sm:px-space-lg"
        contentClassName="mx-auto w-full max-w-2xl"
      >
        <TranscriptList skipOffscreen>
          {ids.map((id) => (
            <ExploreMessageRow
              key={id}
              id={id}
              transcript={transcript}
              latest={id === lastAnswer}
              active={isStreaming && id === lastAnswer}
              onCopy={copy}
              onRegenerate={
                !isStreaming && answers.includes(id) ? regenerate : undefined
              }
              onEdit={id === editable ? edit : undefined}
            />
          ))}
        </TranscriptList>
      </ChatScrollViewport>
      {onQuote && <AnswerSelection rootRef={root} onAsk={onQuote} />}
      <TurnRail turns={turns} rootRef={root} />
    </div>
  )
})

interface ExploreRowProps {
  /** The row's key in the transcript, not the message's own id. */
  id: string
  /** The newest answer: it keeps its actions visible and offers the retry. */
  latest: boolean
  /** A run is in progress and this answer is the one it writes. */
  active: boolean
  onCopy: (content: string) => void
  /** On answers to a question, while no other answer is written. */
  onRegenerate?: (id: string) => void
  /** On the newest question only. */
  onEdit?: (text: string) => boolean
}

const ExploreMessageRow = memo(function ExploreMessageRow({
  transcript,
  onEdit,
  ...row
}: ExploreRowProps & { transcript: ExploreTranscript }) {
  const message = useTranscriptMessage(transcript, row.id)
  if (!message) return null
  return message.role === 'user' ? (
    <ExploreQuestionRow
      id={row.id}
      message={message}
      onCopy={row.onCopy}
      onEdit={onEdit}
    />
  ) : (
    <ExploreAnswerRow message={message} {...row} />
  )
})

function ExploreQuestionRow({
  id,
  message,
  onCopy,
  onEdit,
}: Pick<ExploreRowProps, 'id' | 'onCopy' | 'onEdit'> & {
  message: ExploreMessage
}) {
  const content = message.content || ''
  const { files, docIds } = message
  const { button, editor } = useQuestionEdit(content, onEdit)
  const body = useMemo(
    () => (
      <>
        <QuestionText content={content} />
        <ExploreMessageAttachments files={files} />
        <QuestionScope docIds={docIds} />
      </>
    ),
    [content, files, docIds],
  )
  const actions = useMemo(
    () =>
      content.trim() ? (
        <>
          <MessageActionsFooter
            className="flex"
            content={content}
            onCopy={() => onCopy(content)}
            showTTS={false}
            showRegenerate={false}
            showFeedback={false}
          />
          {button}
        </>
      ) : undefined,
    [content, onCopy, button],
  )
  return (
    <TranscriptRow
      id={id}
      from="user"
      body={
        editor ? (
          <>
            {editor}
            <ExploreMessageAttachments files={files} />
            <QuestionScope docIds={docIds} />
          </>
        ) : (
          body
        )
      }
      actions={editor ? undefined : actions}
    />
  )
}

function ExploreAnswerRow({
  id,
  message,
  latest,
  active,
  onCopy,
  onRegenerate,
}: Omit<ExploreRowProps, 'onEdit'> & { message: ExploreMessage }) {
  const content = message.content || ''
  const { thinking, references, runPhase, modelIdentity } = message
  const messageId = message.id
  const streaming =
    active && (runPhase === 'running' || runPhase === 'cancelRequested')
  // Dots only until the first answer or reasoning text arrives.
  const waiting = streaming && !content && !thinking
  const regenerate = useMemo(
    () => onRegenerate && (() => onRegenerate(id)),
    [onRegenerate, id],
  )
  const retry = latest ? regenerate : undefined
  const partial = Boolean(content.trim() || thinking?.trim())
  const inApp = Boolean(message.turn)
  const notice = useMemo(
    () => (
      <ExploreRunNotice
        phase={runPhase}
        partial={partial}
        inApp={inApp}
        onRetry={retry}
      />
    ),
    [runPhase, partial, inApp, retry],
  )
  const finished = !runPhase || runPhase === 'completed'
  const body = useMemo(
    () =>
      waiting ? (
        <ChatBubbleLoading />
      ) : (
        <ExploreChatAnswer
          content={content}
          thinking={thinking}
          messageId={messageId}
          references={references}
          isStreaming={streaming}
          runPhase={runPhase}
          notice={notice}
          identity={modelIdentity ?? NO_IDENTITY}
        />
      ),
    [
      waiting,
      content,
      thinking,
      messageId,
      references,
      streaming,
      runPhase,
      notice,
      modelIdentity,
    ],
  )
  const actions = useMemo(
    () =>
      streaming || !content.trim() ? undefined : (
        <>
          <MessageActionsFooter
            className="flex"
            content={content}
            answerId={messageId}
            onCopy={() => onCopy(content)}
            onRegenerate={regenerate}
            showTTS
            // The newest answer, unfinished, offers its retry in the notice.
            showRegenerate={finished || !retry}
            showFeedback={false}
          />
          {message.turn && finished && (
            <SessionTurnActions
              turn={message.turn}
              messageId={messageId ?? id}
            />
          )}
        </>
      ),
    [
      streaming,
      content,
      onCopy,
      regenerate,
      retry,
      finished,
      message.turn,
      id,
      messageId,
    ],
  )
  return (
    <TranscriptRow
      id={id}
      from="assistant"
      phase={streaming ? 'running' : undefined}
      body={body}
      actions={actions}
      persistent={latest}
    />
  )
}
