import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChatJumpToLatest } from '@/components/patterns/chat/chat-jump-to-latest'
import '@/components/patterns/chat/chat-scroll-viewport.css'
import { useChatScrollFollow } from '@/hooks/use-chat-scroll-follow'
import {
  useRuntimeLastQuestionId,
  type RuntimeRows,
} from '../features/runtime-workbench/runtime-transcript'

interface ShareChatViewportProps {
  rows: RuntimeRows
  sessionId: string | null
  running: boolean
  widget?: boolean
  children: ReactNode
}

export function ShareChatViewport({
  rows,
  sessionId,
  running,
  widget = false,
  children,
}: ShareChatViewportProps) {
  const { t } = useTranslation()
  const question = useRuntimeLastQuestionId(rows)
  const {
    container,
    containerRef,
    contentRef,
    isFollowing,
    hasNewContent,
    scrollToLatest,
  } = useChatScrollFollow()

  // A response can end in an interactive form. Follow the end of the turn
  // until the reader scrolls away. Only a new submission or session resumes it.
  useLayoutEffect(() => {
    scrollToLatest()
  }, [container, rows, question, scrollToLatest])
  useLayoutEffect(() => {
    // An action can submit without appending a user message.
    if (running) scrollToLatest()
  }, [running, scrollToLatest])
  const previousSession = useRef(sessionId)
  useLayoutEffect(() => {
    // The first response assigns an id to the conversation already on screen.
    if (previousSession.current && previousSession.current !== sessionId)
      scrollToLatest()
    previousSession.current = sessionId
  }, [sessionId, scrollToLatest])

  useEffect(() => {
    if (!widget || !container) return
    const forwardAtEdge = (event: WheelEvent) => {
      const { scrollTop, clientHeight, scrollHeight } = container
      if (
        (scrollTop <= 0 && event.deltaY < 0) ||
        (scrollTop + clientHeight >= scrollHeight - 1 && event.deltaY > 0)
      ) {
        event.preventDefault()
        window.parent.postMessage(
          { type: 'SCROLL_PASSTHROUGH', deltaY: event.deltaY },
          '*',
        )
      }
    }
    container.addEventListener('wheel', forwardAtEdge, { passive: false })
    return () => container.removeEventListener('wheel', forwardAtEdge)
  }, [container, widget])

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={containerRef}
        role="log"
        aria-label={t('chat.scroll.region')}
        aria-live="polite"
        aria-busy={running || undefined}
        tabIndex={-1}
        className="chat-scroll-viewport min-h-0 flex-1 overflow-y-auto outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-inset"
      >
        <div ref={contentRef} className="min-h-full">
          {children}
        </div>
      </div>
      {!isFollowing && (
        <ChatJumpToLatest
          hasNewContent={hasNewContent}
          onJump={() => {
            scrollToLatest('smooth')
            container?.focus({ preventScroll: true })
          }}
        />
      )}
    </div>
  )
}
