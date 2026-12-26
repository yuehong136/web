import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react'
import { Copy, MessageSquareQuote } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { clipQuote } from '@/lib/chat/quoted-question'
import { readSelectedText, type SelectedText } from '@/lib/chat/selected-text'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import './selection-toolbar.css'

/** A selection made with the keyboard is offered once it stops changing. */
const SETTLED_MS = 250
const GAP = 8

export interface SelectionToolbarProps {
  /** The positioned element around the thread. */
  rootRef: RefObject<HTMLElement | null>
  /** Takes the selected text as the quote of the next question. */
  onAsk: (text: string) => void
}

const isField = (element: Element | null) =>
  element instanceof HTMLElement &&
  (element.isContentEditable || element.matches('input,textarea,select'))

/** Above the first selected line, or below the last one where there is no room. */
function place(toolbar: HTMLElement, root: HTMLElement, range: Range) {
  const lines = Array.from(range.getClientRects()).filter(({ width }) => width)
  const [first] = lines
  const last = lines.at(-1)
  if (!first || !last) return
  const frame = root.getBoundingClientRect()
  const { offsetWidth: width, offsetHeight: height } = toolbar
  const above = first.top - frame.top - height - GAP
  const below = last.bottom - frame.top + GAP
  const left = first.left + first.width / 2 - frame.left - width / 2
  const fit = (value: number, room: number) =>
    Math.max(GAP, Math.min(value, room - GAP))
  toolbar.style.left = `${fit(left, frame.width - width)}px`
  toolbar.style.top = `${fit(above >= GAP ? above : below, frame.height - height)}px`
}

/**
 * Offers to ask about, or copy, text selected in a finished answer. It appears
 * when a selection is made and never takes the focus by itself: Tab goes to
 * it. Touch selections keep the system's own menu.
 */
export function SelectionToolbar({ rootRef, onAsk }: SelectionToolbarProps) {
  const { t } = useTranslation()
  const toolbar = useRef<HTMLDivElement>(null)
  /** Where Tab came from, for Escape to go back to. */
  const cameFrom = useRef<Element | null>(null)
  const [selected, setSelected] = useState<SelectedText | null>(null)
  const open = selected !== null

  useLayoutEffect(() => {
    if (selected && toolbar.current && rootRef.current)
      place(toolbar.current, rootRef.current, selected.range)
  }, [selected, rootRef])

  useEffect(() => {
    let timer = 0
    let pressed = false
    let touch = false
    /** Whether this press made the selection, or only left one in place. */
    let selecting = false
    const close = () => {
      window.clearTimeout(timer)
      setSelected(null)
    }
    const offer = () => {
      const root = rootRef.current
      setSelected(root && !pressed && !touch ? readSelectedText(root) : null)
    }
    const offerAfter = (delay: number) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(offer, delay)
    }
    const press = (event: PointerEvent) => {
      if (toolbar.current?.contains(event.target as Node)) return
      pressed = true
      selecting = false
      touch = event.pointerType === 'touch'
      close()
    }
    const release = () => {
      if (!pressed) return
      pressed = false
      // The click that follows may still clear the selection.
      if (selecting) offerAfter(0)
    }
    const change = () => {
      selecting = true
      close()
      if (!pressed) offerAfter(SETTLED_MS)
    }
    const typed = () => {
      touch = false
    }
    // The text moves away from under the toolbar. Other lists may scroll, as
    // the steps of an answer being written do.
    const scroll = ({ target }: Event) => {
      const { anchorNode } = document.getSelection() ?? {}
      if (anchorNode && target instanceof Node && target.contains(anchorNode))
        close()
    }
    offerAfter(SETTLED_MS)
    document.addEventListener('selectionchange', change)
    document.addEventListener('pointerdown', press, true)
    document.addEventListener('pointerup', release, true)
    document.addEventListener('pointercancel', release, true)
    document.addEventListener('keydown', typed, true)
    document.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', close)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('selectionchange', change)
      document.removeEventListener('pointerdown', press, true)
      document.removeEventListener('pointerup', release, true)
      document.removeEventListener('pointercancel', release, true)
      document.removeEventListener('keydown', typed, true)
      document.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', close)
    }
  }, [rootRef])

  useEffect(() => {
    if (!open) return undefined
    const keydown = (event: KeyboardEvent) => {
      const { activeElement } = document
      const inside = toolbar.current?.contains(activeElement)
      if (event.key === 'Escape' && !event.isComposing) {
        // Before the composer reads it as "stop the answer".
        event.preventDefault()
        event.stopPropagation()
        if (inside && cameFrom.current instanceof HTMLElement)
          cameFrom.current.focus({ preventScroll: true })
        setSelected(null)
      } else if (
        event.key === 'Tab' &&
        !event.shiftKey &&
        !inside &&
        !isField(activeElement)
      ) {
        event.preventDefault()
        cameFrom.current = activeElement
        toolbar.current?.querySelector('button')?.focus({ preventScroll: true })
      }
    }
    // A card, menu or dialog opened over the thread takes the keys from here on.
    const focus = ({ target }: FocusEvent) => {
      if (!rootRef.current?.contains(target as Node)) setSelected(null)
    }
    // The sidebar or a panel beside the thread wraps the lines anew.
    const root = rootRef.current
    const width = root?.clientWidth
    const observer =
      root && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (root.clientWidth !== width) setSelected(null)
          })
        : undefined
    if (root) observer?.observe(root)
    document.addEventListener('keydown', keydown, true)
    document.addEventListener('focusin', focus)
    return () => {
      observer?.disconnect()
      document.removeEventListener('keydown', keydown, true)
      document.removeEventListener('focusin', focus)
    }
  }, [open, rootRef])

  const step = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const { activeElement } = document
    const next =
      activeElement?.nextElementSibling ?? activeElement?.previousElementSibling
    if (next instanceof HTMLElement) next.focus({ preventScroll: true })
  }

  return (
    <>
      {/* In the page before there is a toolbar, so that its text is read out. */}
      <output className="sr-only">
        {open ? t('chat.selection.hint') : ''}
      </output>
      {selected && (
        <div
          ref={toolbar}
          role="toolbar"
          tabIndex={-1}
          aria-label={t('chat.selection.label')}
          className="selection-toolbar"
          // A press would move the focus and drop the selection.
          onMouseDown={(event) => event.preventDefault()}
          onKeyDown={step}
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            leftIcon={<MessageSquareQuote aria-hidden="true" />}
            onClick={() => {
              setSelected(null)
              onAsk(clipQuote(selected.text))
            }}
          >
            {t('chat.selection.ask')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            leftIcon={<Copy aria-hidden="true" />}
            onClick={() => {
              setSelected(null)
              void copyToClipboardWithFeedback(
                selected.text,
                t('common.copied'),
                t('common.copyFailed'),
              )
            }}
          >
            {t('common.copy')}
          </Button>
        </div>
      )}
    </>
  )
}
