import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MessagePartsProps } from '@/components/chat/message-parts'
import { ChatWorkspace } from '@/components/chat/chat-workspace'
import type { ChatComposerRef } from '@/components/chat/chat-composer'
import { useChatWorkspace } from '@/components/chat/chat-workspace-context'
import { ChatThreadHeader } from '@/components/chat/chat-thread-header'
import {
  TurnRail,
  sameTurns,
  type ThreadTurn,
} from '@/components/chat/turn-rail'
import { useAuthStore } from '@/stores/auth'
import { ChatScrollViewport } from '@/components/patterns/chat/chat-scroll-viewport'
import { PageLoadingState } from '@/components/patterns/page-states'
import { useFetchConversationsByDialog } from '@/hooks/use-chat-request'
import { useFetchMyLLMs } from '@/hooks/use-llm-request'
import {
  stableSelector,
  useTranscript,
  type TranscriptState,
  type TranscriptStore,
} from '@/lib/chat/transcript-store'
import { useHomeStore } from '@/stores/home'
import { HomeComposer } from './home-composer'
import { ComposerEntrance } from './composer-entrance'
import type { ComposerOrigin } from './composer-origin'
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
import type { HomeLocalThread } from '../hooks/use-home-local-threads'
import { useHomeChatOptions } from '../hooks/use-home-chat-options'
import { HomeThreadActions } from './local-threads'

interface ChatSectionProps {
  /** The shown conversation; its rows subscribe to their own messages. */
  transcript: TranscriptStore<ChatMessage>
  currentConversationId?: string | null
  runSend?: TurnScope['run']
  updateMessages?: TranscriptStore<ChatMessage>['setMessages']
  inputValue: string
  onInputChange: (value: string) => void
  onSend: () => void
  onStop: () => void
  isStreaming: boolean
  isLoadingHistory?: boolean
  isSendPending?: boolean
  /** Where the welcome composer was when this conversation's first message left it. */
  composerOrigin?: ComposerOrigin | null
  /** Model and MCP conversations set aside during this visit. */
  localThreads?: HomeLocalThread[]
  onOpenLocalThread?: (id: string) => void
  /** Model and MCP chats only; app conversations start from the shell panel. */
  onNewChat?: () => void
  /** Asks again in place of the newest answer when it failed or was cut off. */
  onRetry?: (assistantId: string) => void
}

export function ChatSection(props: ChatSectionProps) {
  const user = useAuthStore((state) => state.user)
  const appId = useHomeStore((state) => state.selectedApps[0]?.id)
  const conversationId = useHomeStore((state) => state.selectedConversationId)
  return (
    <ChatWorkspace
      scopeKey={`${user?.id ?? ''}:${user?.tenant_id ?? ''}:${appId ?? ''}:${conversationId ?? ''}`}
    >
      <ChatSectionContent {...props} />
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
}: {
  appId: string
  conversationId: string
  question?: string
}) {
  const { t } = useTranslation()
  const { conversations } = useFetchConversationsByDialog(appId)
  const saved = conversations.find(({ id }) => id === conversationId)
  return (
    saved?.name?.trim() ||
    saved?.title?.trim() ||
    question ||
    t('desktop.conversations.untitled')
  )
}

// What the header, the turn rail and the scroll anchor read from the thread.
// Each keeps its previous value while a chunk only grows the answer's text,
// so the section around the thread does not render per chunk.
const selectTurns = (state: HomeTranscriptState): ThreadTurn[] =>
  state.messages
    .filter((message) => message.role === 'user')
    .map((message) => ({ id: message.id, question: message.content }))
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
  inputValue,
  onInputChange,
  onSend,
  onStop,
  isStreaming,
  isLoadingHistory = false,
  isSendPending = false,
  composerOrigin = null,
  localThreads = [],
  onOpenLocalThread = () => {},
  onNewChat,
  onRetry,
}: ChatSectionProps) {
  const { t } = useTranslation()
  const composer = useRef<ChatComposerRef>(null)
  const workspace = useChatWorkspace()!
  const { myLLMs } = useFetchMyLLMs()
  const { viewReference } = workspace
  const openEvidence = useCallback<MessagePartsProps['onViewReference']>(
    (chunk, references, options) =>
      viewReference(chunk, references, options?.messageId, options),
    [viewReference],
  )
  const thread = useRef<HTMLDivElement>(null)
  const selectedApp = useHomeStore((state) => state.selectedApps[0])
  const conversationId = useHomeStore((state) => state.selectedConversationId)
  const selectedModelId = useHomeStore((state) => state.selectedModelId)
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
    selectedApp && conversationId ? (
      <SavedThreadTitle
        appId={selectedApp.id}
        conversationId={conversationId}
        question={question}
      />
    ) : (
      question
    )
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
        <ChatScrollViewport
          anchorKey={turns.at(-1)?.id}
          pending={isSendPending}
          isStreaming={isStreaming}
          className="px-space-md pb-space-lg sm:px-space-lg"
          contentClassName={column}
        >
          {isLoadingHistory ? (
            <PageLoadingState
              title={t('home.input.loadingHistory')}
              description={null}
            />
          ) : (
            <SessionTurnContext.Provider
              value={
                selectedApp &&
                conversationId &&
                conversationId === currentConversationId &&
                runSend &&
                updateMessages
                  ? {
                      chatId: selectedApp.id,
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
                brand={!selectedApp}
                onViewReference={openEvidence}
                onRetry={onRetry}
              />
            </SessionTurnContext.Provider>
          )}
        </ChatScrollViewport>
        <TurnRail turns={turns} rootRef={thread} />
      </div>
      <div className="shrink-0 px-space-sm pt-space-xs pb-space-sm sm:px-space-lg sm:pb-space-md">
        <ComposerEntrance
          origin={composerOrigin}
          focusTarget={composer}
          className={column}
        >
          <HomeComposer
            inputRef={composer}
            value={inputValue}
            onChange={onInputChange}
            onSend={onSend}
            placement="conversation"
            sendBlocked={isLoadingHistory}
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
