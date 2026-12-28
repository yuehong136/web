import {
  useCallback,
  useContext,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { MessagePartsProps } from '@/components/chat/message-parts'
import { ChatWorkspace } from '@/components/chat/chat-workspace'
import type { ChatComposerRef } from '@/components/chat/chat-composer'
import { AnswerSelection } from '@/components/chat/answer-selection'
import { MessageQueue } from '@/components/chat/message-queue'
import { useChatWorkspace } from '@/components/chat/chat-workspace-context'
import { useAskDocument } from '@/components/chat/use-ask-document'
import { ChatThreadHeader } from '@/components/chat/chat-thread-header'
import {
  TurnRail,
  sameTurns,
  type ThreadTurn,
} from '@/components/chat/turn-rail'
import { useAuthStore } from '@/stores/auth'
import { ChatScrollViewport } from '@/components/patterns/chat/chat-scroll-viewport'
import {
  ConversationSkeleton,
  ConversationTitleSkeleton,
  NothingSavedYet,
} from '@/components/patterns/chat/conversation-states'
import { useFetchConversationsByDialog } from '@/hooks/use-chat-request'
import { useFetchMyLLMs } from '@/hooks/use-llm-request'
import {
  stableSelector,
  useTranscript,
  type TranscriptState,
  type TranscriptStore,
} from '@/lib/chat/transcript-store'
import { ComposerEntrance } from '@/components/chat/composer-entrance'
import type { ComposerOrigin } from '@/components/chat/composer-origin'
import type { QueuedMessages } from '@/lib/chat/message-queue'
import { DocumentScopeContext } from '@/lib/chat/document-scope'
import { splitQuote } from '@/lib/chat/quoted-question'
import type { ChatScrollMemory } from '@/hooks/chat-scroll-position'
import { HomeComposer } from './home-composer'
import {
  renderHomeThreadIdentity,
  type HomeAnswerSource,
} from './home-thread-identity'
import {
  SessionTurnContext,
  type TurnScope,
} from '@/components/chat/session-turn-actions'
import { applyTurnChange } from '@/lib/chat/session-turn'
import { HomeTranscript } from './home-transcript'
import type { ChatMessage } from '../types'
import type { HomeLocalThread } from '../session/home-session'
import { useHomeChatOptions } from '../hooks/use-home-chat-options'
import { useHomeSelection } from '../hooks/use-home-selection'
import { HomeThreadActions } from './local-threads'

interface ChatSectionProps {
  /** The shown conversation; its rows subscribe to their own messages. */
  transcript: TranscriptStore<ChatMessage>
  /** Changes with the shown conversation, not when a new one gets its id. */
  threadId?: string
  currentConversationId?: string | null
  runSend?: TurnScope['run']
  updateMessages?: TranscriptStore<ChatMessage>['setMessages']
  inputValue: string
  onInputChange: (value: string) => void
  /** The passage of an answer the next question is about. */
  quote?: string
  onQuoteChange?: (quote: string) => void
  onSend: () => void
  onStop: () => void
  isStreaming: boolean
  isLoadingHistory?: boolean
  /** Reads the saved conversation again. */
  onReload?: () => void
  isSendPending?: boolean
  /** Where the welcome composer was when this conversation's first message left it. */
  composerOrigin?: ComposerOrigin | null
  /** Model and MCP conversations set aside during this visit. */
  localThreads?: HomeLocalThread[]
  onOpenLocalThread?: (id: string) => void
  /** Model and MCP chats only; app conversations start from the shell panel. */
  onNewChat?: () => void
  /** Asks the last question again, or an edited version of it. */
  onRetry?: (assistantId: string, edited?: string) => boolean
  /** Messages waiting for the running answer. */
  queue?: QueuedMessages
  /** Queues the draft; without it Enter waits for the answer. */
  onQueue?: (text: string) => void
  /** Puts a queued message back into the draft. */
  onEditQueued?: (id: string) => void
  /** Where the reader was when this conversation was left. */
  scrollMemory?: ChatScrollMemory
}

export function ChatSection(props: ChatSectionProps) {
  const user = useAuthStore((state) => state.user)
  const { appId, conversationId } = useHomeSelection()
  const composer = useRef<ChatComposerRef>(null)
  const focusComposer = useCallback(() => composer.current?.focus(), [])
  const askDocument = useAskDocument(
    useContext(DocumentScopeContext),
    focusComposer,
  )
  return (
    <ChatWorkspace
      scopeKey={`${user?.id ?? ''}:${user?.tenant_id ?? ''}:${appId ?? ''}:${conversationId ?? ''}`}
      onAskDocument={askDocument}
    >
      <ChatSectionContent
        {...props}
        composer={composer}
        focusComposer={focusComposer}
      />
    </ChatWorkspace>
  )
}

type HomeTranscriptState = TranscriptState<ChatMessage>

// Read from the same app-scoped list as the sidebar. A saved conversation
// may have been renamed or contain only the app's opening message.
function SavedThreadTitle({
  appId,
  conversationId,
  question,
  isLoading,
}: {
  appId: string
  conversationId: string
  question?: string
  isLoading: boolean
}) {
  const { t } = useTranslation()
  const { conversations } = useFetchConversationsByDialog(appId, conversationId)
  const saved = conversations.find(({ id }) => id === conversationId)
  const name = saved?.name?.trim() || saved?.title?.trim() || question
  if (!name && isLoading) return <ConversationTitleSkeleton />
  return name || t('desktop.conversations.untitled')
}

// What the header, the turn rail and the scroll anchor read from the thread.
// Each keeps its previous value while a chunk only grows the answer's text,
// so the section around the thread does not render per chunk.
const selectTurns = (state: HomeTranscriptState): ThreadTurn[] =>
  state.messages
    .filter((message) => message.role === 'user')
    .map((message) => ({
      id: message.id,
      question: splitQuote(message.content).question,
    }))
const selectLatestAnswer = (
  state: HomeTranscriptState,
): HomeAnswerSource | null => {
  const latest = state.messages.findLast(
    (message) => message.role === 'assistant',
  )
  return latest
    ? {
        contextManifest: latest.contextManifest,
        modelIdentity: latest.modelIdentity,
      }
    : null
}
const sameAnswerSource = (
  previous: HomeAnswerSource | null,
  next: HomeAnswerSource | null,
) =>
  previous?.contextManifest === next?.contextManifest &&
  previous?.modelIdentity === next?.modelIdentity &&
  (previous === null) === (next === null)

function ChatSectionContent({
  currentConversationId,
  runSend,
  updateMessages,
  transcript,
  threadId,
  inputValue,
  onInputChange,
  quote,
  onQuoteChange,
  onSend,
  onStop,
  isStreaming,
  isLoadingHistory = false,
  onReload,
  isSendPending = false,
  composerOrigin = null,
  localThreads = [],
  onOpenLocalThread = () => {},
  onNewChat,
  onRetry,
  queue,
  onQueue,
  onEditQueued = () => {},
  scrollMemory,
  composer,
  focusComposer,
}: ChatSectionProps & {
  composer: RefObject<ChatComposerRef | null>
  focusComposer: () => void
}) {
  const { t } = useTranslation()
  // The button or the field that asked again leaves with the old pair. Its
  // focus goes to the draft, where Escape stops the new answer.
  const askAgain = useCallback(
    (assistantId: string, edited?: string) => {
      const accepted = onRetry?.(assistantId, edited) ?? false
      if (accepted && !window.matchMedia?.('(pointer: coarse)').matches)
        focusComposer()
      return accepted
    },
    [onRetry, focusComposer],
  )
  const editQueued = (id: string) => {
    onEditQueued(id)
    // After the draft has been put together, at its end.
    requestAnimationFrame(() => {
      const input = composer.current?.inputElement
      composer.current?.focus()
      input?.setSelectionRange(input.value.length, input.value.length)
    })
  }
  const workspace = useChatWorkspace()!
  const { myLLMs } = useFetchMyLLMs()
  const { viewReference } = workspace
  const openEvidence = useCallback<MessagePartsProps['onViewReference']>(
    (chunk, references, options) =>
      viewReference(chunk, references, options?.messageId, options),
    [viewReference],
  )
  const thread = useRef<HTMLDivElement>(null)
  const {
    appId,
    app: selectedApp,
    conversationId,
    modelId: selectedModelId,
  } = useHomeSelection()
  const fullWidth = useHomeChatOptions((state) => state.fullWidth)
  const column = fullWidth ? 'w-full' : 'mx-auto w-full max-w-2xl'
  const [selectors] = useState(() => ({
    turns: stableSelector(selectTurns, sameTurns),
    latestAnswer: stableSelector(selectLatestAnswer, sameAnswerSource),
  }))
  const turns = useTranscript(transcript, selectors.turns)
  const latestAnswer = useTranscript(transcript, selectors.latestAnswer)
  const question = turns[0]?.question.trim()
  const title =
    appId && conversationId ? (
      <SavedThreadTitle
        appId={appId}
        conversationId={conversationId}
        question={question}
        isLoading={isLoadingHistory}
      />
    ) : (
      question
    )
  // Read back without a question: no answer has been completed in it yet.
  const isUnsaved =
    Boolean(conversationId) &&
    conversationId === currentConversationId &&
    !turns.length &&
    !isSendPending
  return (
    <div className="app-chat-area home-chat-area flex min-h-0 flex-1 flex-col">
      <ChatThreadHeader
        title={title || t('chat.thread.newChat')}
        placeholder={!title}
        identity={renderHomeThreadIdentity({
          app: selectedApp,
          latest: latestAnswer,
          providers: myLLMs ?? {},
          selectedModelId,
        })}
        actions={
          <HomeThreadActions
            threads={localThreads}
            onOpen={onOpenLocalThread}
            onNewChat={onNewChat}
          />
        }
      />
      <div ref={thread} className="relative flex min-h-0 flex-1 flex-col">
        {isLoadingHistory ? (
          <ConversationSkeleton fullWidth={fullWidth} />
        ) : (
          <ChatScrollViewport
            // Every conversation opens where it was left, or at its latest.
            key={threadId}
            anchorKey={turns.at(-1)?.id}
            pending={isSendPending}
            isStreaming={isStreaming}
            memory={scrollMemory}
            className="px-space-md pb-space-lg sm:px-space-lg"
            contentClassName={column}
          >
            <SessionTurnContext.Provider
              value={
                appId &&
                conversationId &&
                conversationId === currentConversationId &&
                runSend &&
                updateMessages
                  ? {
                      chatId: appId,
                      sessionId: conversationId,
                      busy: isSendPending || isStreaming,
                      run: runSend,
                      apply: (turn, updated) =>
                        updateMessages((prev) =>
                          applyTurnChange(prev, turn, updated),
                        ),
                    }
                  : null
              }
            >
              <HomeTranscript
                transcript={transcript}
                isStreaming={isStreaming}
                providers={myLLMs}
                brand={!appId}
                onViewReference={openEvidence}
                onRetry={onRetry && askAgain}
              />
            </SessionTurnContext.Provider>
            {isUnsaved && onReload && <NothingSavedYet onRefresh={onReload} />}
          </ChatScrollViewport>
        )}
        {onQuoteChange && (
          <AnswerSelection
            rootRef={thread}
            onAsk={(text) => {
              onQuoteChange(text)
              focusComposer()
            }}
          />
        )}
        <TurnRail turns={turns} rootRef={thread} />
      </div>
      <div className="shrink-0 px-space-sm pt-space-xs pb-space-sm sm:px-space-lg sm:pb-space-md">
        <ComposerEntrance
          origin={composerOrigin}
          focusTarget={composer}
          className={column}
        >
          {queue && (
            <MessageQueue
              items={queue.items}
              paused={queue.paused}
              running={isStreaming}
              onSendNow={queue.sendNow}
              onEdit={editQueued}
              onRemove={queue.take}
              onResume={queue.resume}
              focusComposer={focusComposer}
            />
          )}
          <HomeComposer
            inputRef={composer}
            value={inputValue}
            onChange={onInputChange}
            quote={quote}
            onQuoteChange={onQuoteChange}
            onSend={onSend}
            onQueue={onQueue}
            placement="conversation"
            sendBlocked={isLoadingHistory || (!!appId && !selectedApp)}
            request={
              isStreaming
                ? { phase: 'running', stop: onStop }
                : { phase: isSendPending ? 'preparing' : 'idle' }
            }
          />
        </ComposerEntrance>
      </div>
    </div>
  )
}
