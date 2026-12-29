/**
 * Adapted from shadcn/ui's Base UI Inline Citation example (MIT).
 * https://ui.shadcn.com/docs/ai-elements/base/inline-citation
 * HoverCard handles the pointer path. The same button opens an accessible
 * Popover for pinned actions, keyboard and touch. Only one card is mounted.
 */
import {
  createContext,
  useContext,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { Files, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@/components/ui/hover-card'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { cn } from '@/lib/utils'

type Mode = 'preview' | 'pinned' | null
type Action = 'previous' | 'next' | 'copy'

interface InlineCitationProps {
  numbers: number[]
  label: string
  selected?: boolean
  onStart: () => void
  /** What the marker says after its first number. */
  text?: ReactNode
  /** Where a press leads. Without it, a press pins the card. */
  onOpen?: () => void
  children: ReactNode
}

const MARKER = '[data-citation-chip]'

/**
 * J and K step through the citations of a conversation, as they do through
 * the passages beside it. They are plain letters, so they only work while a
 * marker has the focus and never reach someone who is writing.
 */
function stepOnKey(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const step = { j: 1, k: -1 }[event.key.toLowerCase()]
  if (!step) return
  const marker = event.currentTarget
  const markers = [
    ...(
      marker.closest('[role="log"], [role="dialog"]') ?? marker.ownerDocument
    ).querySelectorAll<HTMLElement>(MARKER),
  ]
  event.preventDefault()
  // Scrolled into view: the next citation is often further down.
  markers[markers.indexOf(marker) + step]?.focus()
}

const CitationActionsContext = createContext<{
  pin: (action: Action) => void
  openDetail: () => void
} | null>(null)

export function useInlineCitationActions() {
  const actions = useContext(CitationActionsContext)
  if (!actions) throw new Error('Citation actions require an InlineCitation')
  return actions
}

const cardProps = {
  align: 'start',
  // Leave later lines and their citations readable. The positioner flips
  // when the viewport has more room below the current passage.
  side: 'top',
  sideOffset: 8,
  className:
    'citation-card flex w-[23rem] flex-col gap-space-xs rounded-radius-xl p-space-base',
} as const

export function InlineCitation({
  numbers,
  label,
  selected,
  onStart,
  text,
  onOpen,
  children,
}: InlineCitationProps) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<Mode>(null)
  const triggerId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const requestedAction = useRef<Action | null>(null)
  const openingDetail = useRef(false)
  /** The pointer has not left the marker since it was pressed. */
  const pressed = useRef(false)
  const pinned = mode === 'pinned'

  const show = (next: Mode) => {
    if (next && !mode) {
      requestedAction.current = null
      onStart()
    }
    setMode(next)
  }
  const content = (
    <CitationActionsContext
      value={{
        pin: (action) => {
          if (!pinned) {
            requestedAction.current = action
            show('pinned')
          }
        },
        openDetail: () => {
          // The evidence panel takes focus and returns it to the marker on exit.
          openingDetail.current = pinned
          show(null)
          trigger.current?.focus({ preventScroll: true })
        },
      }}
    >
      {children}
    </CitationActionsContext>
  )
  return (
    <Popover
      open={pinned}
      triggerId={triggerId}
      onOpenChange={(open, details) => {
        if (!onOpen || details.reason !== 'trigger-press') {
          show(open ? 'pinned' : null)
          return
        }
        show(null)
        pressed.current = trigger.current?.matches(':hover') ?? false
        // WebKit does not focus a pressed button, and this is where the
        // reader comes back to.
        trigger.current?.focus({ preventScroll: true })
        onOpen()
      }}
    >
      <HoverCard
        open={mode === 'preview'}
        onOpenChange={(open, details) => {
          if (pinned || (open && details.reason !== 'trigger-hover')) return
          // Someone who has just opened the source is not asking for its card.
          if (open && pressed.current) return
          // Keep one deliberate selection while the pointer passes over
          // nearby markers. Clicking another marker still switches directly.
          if (
            open &&
            trigger.current?.ownerDocument.querySelector(
              `${MARKER}[aria-expanded="true"]`,
            )
          )
            return
          show(open ? 'preview' : null)
        }}
      >
        <sup className="citation-chip-anchor">
          <PopoverTrigger
            id={triggerId}
            ref={trigger}
            aria-label={label}
            aria-current={selected || undefined}
            aria-keyshortcuts="J K"
            // It opens the source beside the answer, not a dialog of its own.
            {...(onOpen && { 'aria-haspopup': undefined })}
            data-citation-chip
            data-citation-number={numbers.join(',')}
            onKeyDown={stepOnKey}
            onPointerLeave={() => {
              pressed.current = false
            }}
            render={
              <HoverCardTrigger
                delay={120}
                closeDelay={100}
                render={<Button type="button" variant="secondary" size="sm" />}
                className={cn(
                  'citation-chip h-5 min-h-0 max-w-full min-w-5 cursor-pointer gap-space-2xs rounded-radius-md border-0 bg-citation-bg px-space-xs py-0 align-baseline text-xs leading-none font-semibold text-citation-fg tabular-nums hover:bg-citation-bg-hover',
                  'aria-expanded:bg-accent-solid aria-expanded:text-accent-on-solid aria-[current=true]:bg-accent-solid aria-[current=true]:text-accent-on-solid',
                  mode === 'preview' && 'bg-citation-bg-hover',
                )}
              />
            }
          >
            {numbers.length > 1 && <Files className="size-3" aria-hidden />}
            {numbers[0]}
            {text}
            {numbers.length > 1 && <span>+{numbers.length - 1}</span>}
          </PopoverTrigger>
        </sup>
        {/* Do not revive a closing preview when the pinned card closes. */}
        {mode === 'preview' && (
          <HoverCardContent {...cardProps}>{content}</HoverCardContent>
        )}
      </HoverCard>
      {mode !== 'preview' && (
        <PopoverContent
          {...cardProps}
          ref={popup}
          aria-label={label}
          initialFocus={() =>
            requestedAction.current
              ? (popup.current?.querySelector<HTMLElement>(
                  `[data-citation-action="${requestedAction.current}"]`,
                ) ?? true)
              : true
          }
          finalFocus={() => {
            const restore = !openingDetail.current
            openingDetail.current = false
            return restore ? trigger.current : false
          }}
        >
          {content}
          <Button
            variant="ghost"
            type="button"
            size="icon-sm"
            className="absolute end-space-sm top-space-sm pointer-coarse:size-9"
            aria-label={t('common.close')}
            data-citation-close
            onClick={() => show(null)}
          >
            <X aria-hidden />
          </Button>
        </PopoverContent>
      )}
    </Popover>
  )
}
