import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowUp, CornerDownRight, PencilLine, Quote, X } from 'lucide-react'
import { MessageAction } from '@/components/patterns/chat/message'
import { Button } from '@/components/ui/button'
import { splitQuote } from '@/lib/chat/quoted-question'
import '@/components/chat/message-queue.css'

interface Item {
  id: string
  text: string
}
interface Row extends Item {
  leaving?: boolean
}

/** Rows that left keep their place until they have closed. */
function mergeRows(previous: Row[], items: readonly Item[]): Row[] {
  const waiting = new Set(items.map(({ id }) => id))
  const rows: Row[] = [...items]
  previous.forEach((row, index) => {
    if (!waiting.has(row.id)) rows.splice(index, 0, { ...row, leaving: true })
  })
  return rows
}

export interface MessageQueueProps {
  items: readonly Item[]
  /** The answer before them did not finish: nothing goes out by itself. */
  paused: boolean
  /** An answer is being written, so sending now has to stop it. */
  running: boolean
  onSendNow: (id: string) => void
  /** Hands the text back to the composer. */
  onEdit: (id: string) => void
  onRemove: (id: string) => void
  onResume: () => void
  /** Moves focus to the draft when the control that had it leaves. */
  focusComposer: () => void
}

/**
 * Messages written while an answer runs, in a tray on the composer's top
 * edge. Each one can go back to the composer, be dropped, or go out at once.
 */
export function MessageQueue({
  items,
  paused,
  running,
  onSendNow,
  onEdit,
  onRemove,
  onResume,
  focusComposer,
}: MessageQueueProps) {
  const { t } = useTranslation()
  const id = useId()
  const [shown, setShown] = useState<{ items: readonly Item[]; rows: Row[] }>({
    items,
    rows: [...items],
  })
  if (shown.items !== items)
    setShown({ items, rows: mergeRows(shown.rows, items) })
  const close = useCallback(
    (gone: string) =>
      setShown((current) => ({
        ...current,
        rows: current.rows.filter((row) => row.id !== gone || !row.leaving),
      })),
    [],
  )
  const remove = (row: Item, button: HTMLElement) => {
    // Keep the keyboard in the list while there is one.
    const entry = button.closest('li')
    const next = entry?.nextElementSibling ?? entry?.previousElementSibling
    const target = next?.querySelector<HTMLElement>('[data-queue-remove]')
    onRemove(row.id)
    if (target) target.focus()
    else focusComposer()
  }
  const { rows } = shown
  return (
    <>
      {/* In the page before there is a queue, so that its text is read out. */}
      <output className="sr-only">
        {!items.length
          ? ''
          : paused
            ? t('chat.queue.paused')
            : t('chat.queue.status', { count: items.length })}
      </output>
      {rows.length > 0 && (
        <section className="message-queue" aria-label={t('chat.queue.title')}>
          {paused && items.length > 0 && (
            <div className="message-queue-row">
              <div>
                <div className="message-queue-content message-queue-notice">
                  <span className="min-w-0 flex-1">
                    {t('chat.queue.paused')}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onResume()
                      focusComposer()
                    }}
                  >
                    {t('chat.queue.resume')}
                  </Button>
                </div>
              </div>
            </div>
          )}
          <ol>
            {rows.map((row, index) => (
              <QueueRow
                key={row.id}
                leaving={Boolean(row.leaving)}
                onClosed={() => close(row.id)}
              >
                <QueuedText id={`${id}-${index}`} text={row.text} />
                <span className="flex shrink-0 items-center text-fg-muted">
                  <MessageAction
                    label={t(
                      running ? 'chat.queue.stopAndSend' : 'chat.queue.sendNow',
                    )}
                    aria-describedby={`${id}-${index}`}
                    onClick={() => {
                      onSendNow(row.id)
                      focusComposer()
                    }}
                  >
                    <ArrowUp aria-hidden="true" />
                  </MessageAction>
                  <MessageAction
                    label={t('chat.queue.edit')}
                    aria-describedby={`${id}-${index}`}
                    onClick={() => onEdit(row.id)}
                  >
                    <PencilLine aria-hidden="true" />
                  </MessageAction>
                  <MessageAction
                    label={t('chat.queue.remove')}
                    aria-describedby={`${id}-${index}`}
                    data-queue-remove
                    onClick={(event) => remove(row, event.currentTarget)}
                  >
                    <X aria-hidden="true" />
                  </MessageAction>
                </span>
              </QueueRow>
            ))}
          </ol>
        </section>
      )}
    </>
  )
}

/** The question; one about a passage says so with the quote mark. */
function QueuedText({ id, text }: { id: string; text: string }) {
  const { t } = useTranslation()
  const { quote, question } = splitQuote(text)
  const Icon = quote ? Quote : CornerDownRight
  return (
    <>
      <Icon
        aria-hidden="true"
        className="size-icon-sm shrink-0 text-fg-subtle"
      />
      <span id={id} title={text} className="min-w-0 flex-1 truncate">
        {quote && <span className="sr-only">{t('chat.quote.attached')}</span>}
        {question}
      </span>
    </>
  )
}

/** Opens when it is added; closes, then reports `onClosed`, once it leaves. */
function QueueRow({
  leaving,
  onClosed,
  children,
}: {
  leaving: boolean
  onClosed: () => void
  children: ReactNode
}) {
  const row = useRef<HTMLLIElement>(null)
  const closed = useRef(onClosed)
  useLayoutEffect(() => {
    closed.current = onClosed
  })
  useLayoutEffect(() => {
    // Nothing to wait for: motion is reduced, or the browser plays none.
    if (leaving && !row.current?.getAnimations?.().length) closed.current()
  }, [leaving])
  return (
    <li
      ref={row}
      className="message-queue-row"
      data-leaving={leaving || undefined}
      inert={leaving}
      onAnimationEnd={(event) => {
        if (leaving && event.target === event.currentTarget) onClosed()
      }}
    >
      <div>
        <div className="message-queue-content">{children}</div>
      </div>
    </li>
  )
}
