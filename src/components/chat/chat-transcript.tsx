import { Bubble, BubbleContent } from '@/components/ui/bubble'
import { memo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { RunPhase } from '@/lib/streaming'
import {
  Message,
  MessageActions,
  MessageContent,
  MessageToolbar,
} from '@/components/patterns/chat/message'
import '@/components/chat/app-chat-message.css'

export interface TranscriptItem {
  id: string
  role: 'user' | 'assistant'
  phase?: RunPhase
  body: ReactNode
  /** Copy, read aloud, retry… Only the latest answer keeps them visible. */
  actions?: ReactNode
  /** One line of meta, e.g. the answering model and time. */
  meta?: ReactNode
  /** Beside the message, e.g. the app and the user in Studio's test chat. */
  avatar?: ReactNode
}

/**
 * One reading column: answers without a bubble, user turns as a compact
 * bubble. The surrounding viewport owns scrolling and the live region.
 */
export function TranscriptList({
  children,
  skipOffscreen = false,
}: {
  children: ReactNode
  /**
   * Rows away from the view skip style, layout and paint until they come
   * near it. The containment clips what a row paints outside its box and
   * makes the row the containing block of `position: fixed` descendants, so
   * a surface turns this on once its rows are checked for both. Tooltips in
   * the rows then render through the portal by themselves; any other floating
   * layer inside a row has to be portalled as well.
   */
  skipOffscreen?: boolean
}) {
  const { t } = useTranslation()
  return (
    <ol
      className="chat-transcript"
      data-offscreen={skipOffscreen ? 'skip' : undefined}
      aria-label={t('chat.scroll.region')}
    >
      {children}
    </ol>
  )
}

export interface TranscriptRowProps extends Omit<TranscriptItem, 'role'> {
  /** Who wrote the message, as `Message` names it. */
  from: TranscriptItem['role']
  /** Keep the actions visible: the latest answer does. */
  persistent?: boolean
}

/**
 * One message in a `TranscriptList`. Questions carry `data-turn-id` for
 * anchoring and the turn rail. A surface that renders each row from its own
 * subscription passes the same `body` and `actions` elements until that
 * message changes, and the row is then skipped while another answer streams.
 */
export const TranscriptRow = memo(function TranscriptRow({
  id,
  from: role,
  phase,
  body,
  actions,
  meta,
  avatar,
  persistent = false,
}: TranscriptRowProps) {
  const { t } = useTranslation()
  return (
    <li
      data-message-id={id}
      data-message-role={role}
      data-run-phase={phase}
      data-turn-id={role === 'user' ? id : undefined}
    >
      <Message
        from={role}
        avatar={avatar}
        aria-label={t(`chat.transcript.${role}`)}
      >
        <MessageContent aria-busy={phase === 'running' || undefined}>
          {role === 'user' ? (
            <Bubble align="end" className="chat-user-bubble">
              <BubbleContent>{body}</BubbleContent>
            </Bubble>
          ) : (
            body
          )}
        </MessageContent>
        {(actions || meta) && (
          <MessageActions persistent={persistent}>
            {actions}
            {meta && <MessageToolbar>{meta}</MessageToolbar>}
          </MessageActions>
        )}
      </Message>
    </li>
  )
})

/**
 * A thread from a prepared list of items, for the surfaces that still keep
 * their messages in component state (Studio's test chat, the Agent runtime).
 * Home and Explore render `TranscriptRow`s from their transcript stores.
 */
export function ChatTranscript({ items }: { items: TranscriptItem[] }) {
  const lastAnswer = items.findLast((item) => item.role === 'assistant')?.id
  return (
    <TranscriptList>
      {items.map(({ role, ...item }) => (
        <TranscriptRow
          key={item.id}
          from={role}
          {...item}
          persistent={item.id === lastAnswer}
        />
      ))}
    </TranscriptList>
  )
}
