import {
  createContext,
  useContext,
  lazy,
  memo,
  Suspense,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { AppChatAnswer } from '@/components/chat/app-chat-answer'
import { ChatBubbleLoading } from '@/components/chat/ChatBubbleLoading'
import { TranscriptRow } from '@/components/chat/chat-transcript'
import { MessageActionsFooter } from '@/components/chat/MessageActionsFooter'
import { shouldTypeOut } from '@/components/chat/typing-heuristics'
import { TypingText } from '@/components/patterns/chat/typing-text'
import { useTranscriptMessage } from '@/lib/chat/transcript-store'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { extractThinkContent } from '@/utils/think-utils'
import { RuntimeTracePanel } from '../../features/runtime-workbench/components/runtime-trace-panel'
import type { RuntimeRows } from '../../features/runtime-workbench/runtime-transcript'
import type {
  RuntimeAttachment,
  RuntimeMessage,
} from '../../features/runtime-workbench/types'
import { hideRawA2UICommandContent } from '../../features/runtime-workbench/utils'
import type { BeginQuery } from '../../types'
import type { AgentXCardActionPayload } from '../../x-card'
import { lazyPanel } from '@/components/ui/lazy-panel'
import {
  shouldShowRuntimeBubbleLoading,
  shouldShowRuntimeMessageFooter,
} from './runtime-message-render-state'
import {
  AssistantAvatar,
  getReferenceChunks,
  RuntimeAttachmentList,
  RuntimeChatMarkdown,
  UserAvatar,
} from './runtime-chat-renderers'
import { RuntimeToolOutputs } from './runtime-tool-outputs'

// Only a shared visit supplies this renderer and its credentials.
export const SharedTrace = createContext<((id: string) => ReactNode) | null>(
  null,
)

// The form a paused run asks its visitor to fill in. Most conversations never
// show one, and it brings the form library with it, so it loads on demand.
const AwaitingInputsForm = lazy(() => import('../../debug-content'))

const AgentXCardRenderer = lazyPanel(async () => ({
  default: (await import('../../x-card/agent-x-card-renderer'))
    .AgentXCardRenderer,
}))

export interface RuntimeChatRowHandlers {
  onSubmitAwaitingInputs: (
    messageId: string,
    values: BeginQuery[],
  ) => void | Promise<void>
  onXCardAction?: (payload: AgentXCardActionPayload) => void | Promise<void>
  onDownloadAttachment?: (file: RuntimeAttachment) => void | Promise<void>
  onViewReference: (chunk: ReferenceChunk, chunks: ReferenceChunk[]) => void
  onCopy: (content: string) => void
}

interface RuntimeChatRowProps extends RuntimeChatRowHandlers {
  rows: RuntimeRows
  rowKey: string
  privateAttachments?: boolean
  canvasId: string
  /** The newest row: only it can still ask the reader for input. */
  latest: boolean
  /** A run is going on, so the newest row's form cannot be sent again. */
  running: boolean
  /** The newest answer keeps its actions in view. */
  persistent: boolean
  /** A narrow panel reads at the small text size. */
  compact: boolean
  userAvatar?: ReactNode
  userId?: string
}

/**
 * One row of a runtime chat, drawn from its own message. While an answer is
 * written only its row renders; the others keep what they drew. The answer
 * itself (retrieval step, reasoning, text, citations, sources) is the one
 * Home and Explore draw; the run's trace, cards, files and input form are
 * placed around it.
 */
export const RuntimeChatRow = memo(function RuntimeChatRow({
  rows,
  rowKey,
  ...props
}: RuntimeChatRowProps) {
  const message = useTranscriptMessage(rows, rowKey)
  // A row leaves the list in the same write that removes its message.
  return message ? (
    <RuntimeMessageRow rowKey={rowKey} message={message} {...props} />
  ) : null
})

function RuntimeMessageRow({
  rowKey,
  message,
  canvasId,
  latest,
  running,
  persistent,
  compact,
  userAvatar,
  userId,
  onSubmitAwaitingInputs,
  onXCardAction,
  privateAttachments,
  onDownloadAttachment,
  onViewReference,
  onCopy,
}: Omit<RuntimeChatRowProps, 'rows'> & { message: RuntimeMessage }) {
  const { t } = useTranslation()
  const sharedTrace = useContext(SharedTrace)
  const [typed, setTyped] = useState(false)
  const isUser = message.role === 'user'
  const isStreaming = Boolean(message.isStreaming)
  const references = useMemo(
    () => getReferenceChunks(message.reference),
    [message.reference],
  )
  const fallback = useMemo(
    () => extractThinkContent(message.content || ''),
    [message.content],
  )
  const thinkContent = message.thinking || fallback.thinkContent
  const errorOnly = !isUser && message.error === message.content
  const mainContent = errorOnly ? '' : fallback.mainContent
  const hasXCard = Boolean(
    message.xCardCommands?.length && message.xCardSurfaceIds?.length,
  )
  const visibleMainContent = hasXCard
    ? hideRawA2UICommandContent(mainContent)
    : mainContent
  // The answer reads reasoning and retrieval out of the text itself; a card's
  // raw command is the one thing kept from it.
  const commandHidden = visibleMainContent !== mainContent
  const answerContent = commandHidden || errorOnly ? '' : message.content || ''
  const answerThinking = commandHidden ? thinkContent : message.thinking
  const useTextTyping =
    !isUser &&
    message.id.startsWith('prologue-') &&
    !isStreaming &&
    !thinkContent &&
    fallback.retrievalStatus === 'none' &&
    !message.error &&
    !message.awaitingInputs?.length &&
    !message.files?.length &&
    references.length === 0 &&
    shouldTypeOut(visibleMainContent)
  const showFooter = shouldShowRuntimeMessageFooter({
    isUser,
    isStreaming,
    mainContent,
    useTextTyping,
    typingCompleted: typed,
  })
  const showLoading = shouldShowRuntimeBubbleLoading(
    {
      message,
      mainContent,
      thinkContent,
      hasRetrieval: fallback.retrievalStatus !== 'none',
      referencesLength: references.length,
      hasXCard,
    },
    isStreaming,
  )

  // An active Trace or input prompt already describes the ongoing work.
  // Reserve the generic thinking indicator above for an empty turn.
  const hasAnswer =
    Boolean(answerContent.trim()) ||
    Boolean(answerThinking) ||
    references.length > 0 ||
    hasXCard ||
    Boolean(message.files?.length)

  const body = showLoading ? (
    <ChatBubbleLoading />
  ) : useTextTyping ? (
    <TypingText text={mainContent} onComplete={() => setTyped(true)} />
  ) : (
    <div className="space-y-space-sm" data-runtime-chat-row>
      {isUser ? (
        <>
          {message.content ? (
            <div className="break-words whitespace-pre-wrap">
              {message.content}
            </div>
          ) : null}
          <RuntimeAttachmentList message={message} />
        </>
      ) : (
        <>
          {message.logEvents?.length ? (
            <RuntimeTracePanel
              events={message.logEvents}
              messageError={message.error}
              loading={isStreaming}
            />
          ) : null}

          {hasAnswer ? (
            <AppChatAnswer
              content={answerContent}
              thinking={answerThinking}
              messageId={message.id}
              references={references}
              isStreaming={isStreaming}
              density={compact ? 'compact' : undefined}
              notice={
                <>
                  {hasXCard ? (
                    <AgentXCardRenderer
                      commands={message.xCardCommands}
                      surfaceIds={message.xCardSurfaceIds}
                      status={message.xCardStatus}
                      onAction={onXCardAction}
                    />
                  ) : null}
                  <RuntimeAttachmentList
                    message={message}
                    privateAttachments={privateAttachments}
                    onDownloadAttachment={onDownloadAttachment}
                  />
                </>
              }
              onViewReference={onViewReference}
            />
          ) : null}

          <RuntimeToolOutputs
            events={message.logEvents}
            loading={isStreaming}
            content={answerContent}
          />

          {message.tips ? (
            <RuntimeChatMarkdown content={message.tips} streaming={false} />
          ) : null}
          {message.awaitingInputs?.length && latest ? (
            <div className="mt-space-md rounded-radius-md border border-line bg-surface p-space-sm">
              <Suspense fallback={<ChatBubbleLoading />}>
                <AwaitingInputsForm
                  canvasId={canvasId}
                  parameters={message.awaitingInputs}
                  prefillValues
                  ok={(values) => onSubmitAwaitingInputs(message.id, values)}
                  isNext={false}
                  loading={running}
                  btnText={t('agent.explore.submitContinue')}
                  className="min-h-0"
                  maxHeight="max-h-none"
                />
              </Suspense>
            </div>
          ) : null}

          {sharedTrace &&
            !isStreaming &&
            message.messageId &&
            !message.sourceMessageId &&
            !message.awaitingInputs?.length &&
            hasAnswer &&
            sharedTrace(message.messageId)}

          {!isStreaming &&
          !hasAnswer &&
          !message.tips &&
          !message.logEvents?.length &&
          !message.awaitingInputs?.length &&
          !message.serverCancelled &&
          !message.error &&
          !message.locallyStopped &&
          !message.interrupted ? (
            <output className="block text-sm text-fg-muted">
              {t('chat.settings.emptyResponse')}
            </output>
          ) : null}
          {message.serverCancelled ? (
            <output className="block text-xs break-words text-fg-muted">
              {t('chat.stream.serverCancelled')}
            </output>
          ) : message.error ? (
            <output
              data-run-error={
                (!message.interrupted && !message.locallyStopped) || undefined
              }
              className={
                message.interrupted || message.locallyStopped
                  ? 'block text-xs break-words text-warning-fg'
                  : 'block text-xs break-words text-danger-fg'
              }
            >
              {message.interrupted
                ? t('agent.runtimePanel.progress.unconfirmed')
                : message.locallyStopped
                  ? t('agent.runtime.runStopped')
                  : message.error}
            </output>
          ) : null}
        </>
      )}
    </div>
  )

  return (
    <TranscriptRow
      id={rowKey}
      // System notes read like answers, as they did in the bubble list.
      from={isUser ? 'user' : 'assistant'}
      phase={isStreaming ? 'running' : undefined}
      persistent={persistent}
      avatar={
        isUser ? (
          ((message.authorId && message.authorId === userId
            ? userAvatar
            : undefined) ?? <UserAvatar />)
        ) : (
          <AssistantAvatar />
        )
      }
      body={body}
      actions={
        showFooter ? (
          <MessageActionsFooter
            className="flex"
            content={mainContent}
            answerId={message.id}
            onCopy={() => onCopy(mainContent)}
            // Speech is made with the reader's own account, and a shared visit has none.
            showTTS={!sharedTrace}
            showRegenerate={false}
            showFeedback={false}
          />
        ) : undefined
      }
    />
  )
}
