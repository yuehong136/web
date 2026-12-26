import { useRef, type Ref } from 'react'
import type { ChatComposerRef } from '@/components/chat/chat-composer'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { useHomeStore } from '@/stores/home'
import { HomeComposer } from './home-composer'
import { HomeGreeting } from './home-greeting'
import { HomeStarters } from './home-starters'
import { HomeRecentWork } from './home-recent-work'
import { useHomeOverview } from '../hooks/use-home-overview'
import type { HomeLocalThread } from '../session/home-session'

// The active conversation already loads this module before the first thread can be saved.
const LocalThreadCards = lazyPanel(async () => ({
  default: (await import('./local-threads')).LocalThreadCards,
}))

const RecentAppConversations = lazyPanel(
  async () => ({
    default: (await import('./recent-app-conversations'))
      .RecentAppConversations,
  }),
  false,
)

interface WelcomeSectionProps {
  inputValue: string
  onInputChange: (value: string) => void
  /** The passage the question is about. */
  quote?: string
  onQuoteChange?: (quote: string) => void
  onSend: () => void
  isSendPending?: boolean
  /** The composer's frame, measured when the first message leaves it. */
  composerRef?: Ref<HTMLDivElement>
  /** Model and MCP conversations set aside during this visit. */
  localThreads?: HomeLocalThread[]
  onOpenLocalThread?: (id: string) => void
}

/**
 * New chat: the tide greeting and the page heading, the composer as the hero,
 * contextual shortcuts, then work to pick up again (the selected app's conversations,
 * otherwise this visit's model and MCP chats, then recently updated apps and
 * knowledge bases).
 */
export function WelcomeSection({
  inputValue,
  onInputChange,
  quote,
  onQuoteChange,
  onSend,
  isSendPending = false,
  composerRef,
  localThreads = [],
  onOpenLocalThread,
}: WelcomeSectionProps) {
  const composer = useRef<ChatComposerRef>(null)
  const app = useHomeStore((state) => state.selectedApps[0])
  const overview = useHomeOverview()
  return (
    <div
      data-home-welcome
      className="flex min-h-0 flex-1 flex-col overflow-y-auto ai-halo px-space-sm sm:px-space-lg"
    >
      <div className="mx-auto my-auto flex w-full max-w-2xl flex-col gap-space-xl py-space-xl sm:py-space-2xl">
        <HomeGreeting
          appName={app?.name}
          knowledgeTotal={overview.knowledgeTotal}
          mcpTotal={overview.mcpTotal}
        />
        <div className="flex flex-col gap-space-sm">
          <div ref={composerRef} data-home-composer="welcome">
            <HomeComposer
              inputRef={composer}
              value={inputValue}
              onChange={onInputChange}
              quote={quote}
              onQuoteChange={onQuoteChange}
              onSend={onSend}
              placement="welcome"
              request={{ phase: isSendPending ? 'preparing' : 'idle' }}
            />
          </div>
          {!isSendPending && (
            <HomeStarters
              draft={inputValue}
              onPick={(prompt) => {
                onInputChange(prompt)
                composer.current?.focus()
              }}
            />
          )}
        </div>
        {app ? (
          <RecentAppConversations />
        ) : (
          <>
            {onOpenLocalThread && localThreads.length > 0 && (
              <LocalThreadCards
                threads={localThreads}
                onOpen={onOpenLocalThread}
              />
            )}
            <HomeRecentWork
              apps={overview.apps}
              knowledgeBases={overview.knowledgeBases}
              loading={overview.loading}
            />
          </>
        )}
      </div>
    </div>
  )
}
