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
  children: ReactNode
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
  children,
}: InlineCitationProps) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<Mode>(null)
  const triggerId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const requestedAction = useRef<Action | null>(null)
  const openingDetail = useRef(false)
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
      onOpenChange={(open) => show(open ? 'pinned' : null)}
    >
      <HoverCard
        open={mode === 'preview'}
        onOpenChange={(open, details) => {
          if (pinned || (open && details.reason !== 'trigger-hover')) return
          // Keep one deliberate selection while the pointer passes over
          // nearby markers. Clicking another marker still switches directly.
          if (
            open &&
            trigger.current?.ownerDocument.querySelector(
              '[data-citation-chip][aria-expanded="true"]',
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
            data-citation-chip
            data-citation-number={numbers.join(',')}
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
