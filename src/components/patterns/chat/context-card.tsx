/**
 * Based on shadcn/ui's Base UI Context example (MIT).
 * https://ui.shadcn.com/docs/ai-elements/base/context
 * Keep the HoverCard preview and anchor a keyboard/touch Popover to its button.
 * Counts come from named resources, not the demo's simulated token usage.
 */
import {
  createContext,
  useContext,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { ChevronDown, Layers3, X } from 'lucide-react'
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

const DismissContext = createContext<((toDraft?: boolean) => void) | null>(null)

export function useContextCardDismiss() {
  const dismiss = useContext(DismissContext)
  if (!dismiss) throw new Error('Expected ContextCard')
  return dismiss
}

interface ContextCardProps {
  stage: 'selected' | 'submitted'
  label: string
  title: string
  count: number
  attribution?: ReactNode
  className?: string
  children: ReactNode
}

const cardProps = {
  align: 'start',
  sideOffset: 8,
  className:
    'flex w-[22rem] flex-col gap-space-sm overflow-auto overscroll-contain rounded-radius-xl p-space-sm text-sm',
} as const

// On a phone the space immediately under the model row is the answer itself.
// Anchor near the bottom of the visual viewport while the keyboard retracts.
const phoneAnchor = {
  getBoundingClientRect() {
    const view = window.visualViewport
    const x = (view?.offsetLeft ?? 0) + (view?.width ?? window.innerWidth) / 2
    const y = (view?.offsetTop ?? 0) + (view?.height ?? window.innerHeight)
    return new DOMRect(x, y, 0, 0)
  },
}

export function ContextCard({
  stage,
  label,
  title,
  count,
  attribution,
  className,
  children,
}: ContextCardProps) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<'preview' | 'pinned' | 'bottom' | null>(null)
  const triggerId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  // Place receipts beside the reading column when room permits. The positioner
  // flips the card above/below the trigger when horizontal space runs out.
  const side = stage === 'submitted' ? 'left' : 'top'
  const pinned = mode === 'pinned' || mode === 'bottom'
  const transferring = useRef(false)

  // The trigger may disappear after the last resource is removed. Transfer
  // focus before unmount, or before the evidence dock captures its opener.
  const dismiss = (toDraft = false) => {
    transferring.current = pinned
    const button = trigger.current
    const target = toDraft
      ? (button?.form?.querySelector('textarea') ?? button)
      : button
    target?.focus({ preventScroll: true })
    setMode(null)
  }
  const card = (
    <div
      className="flex min-w-0 flex-col gap-space-xs"
      data-context-card={stage}
    >
      <div className="flex min-h-8 items-center justify-between gap-space-sm ps-space-sm">
        <span className="inline-flex items-center gap-space-sm font-medium">
          <Layers3 className="size-icon-sm text-accent-fg" aria-hidden />
          {title}
        </span>
        {pinned && (
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t('common.close')}
            onClick={() => setMode(null)}
            className="size-8 pointer-coarse:size-9"
          >
            <X aria-hidden />
          </Button>
        )}
      </div>
      <DismissContext value={dismiss}>{children}</DismissContext>
    </div>
  )

  return (
    <Popover
      triggerId={triggerId}
      open={pinned}
      onOpenChange={(open) => {
        if (!open) return setMode(null)
        transferring.current = false
        const dock =
          stage === 'submitted' &&
          window.innerWidth < 768 &&
          trigger.current &&
          trigger.current.getBoundingClientRect().top < window.innerHeight / 2
        setMode(dock ? 'bottom' : 'pinned')
      }}
    >
      <HoverCard
        open={mode === 'preview'}
        onOpenChange={(open, event) => {
          if (pinned || (open && event.reason !== 'trigger-hover')) return
          if (
            open &&
            trigger.current?.ownerDocument.querySelector(
              '[data-context-stage][aria-expanded="true"]',
            )
          )
            return
          setMode(open ? 'preview' : null)
        }}
      >
        <div
          className={cn('max-w-full min-w-0 text-xs text-fg-muted', className)}
          // Without a contribution to fit-content, a short reply clips the model.
          style={
            attribution
              ? {
                  container: 'context / inline-size',
                  containIntrinsicInlineSize: '26rem',
                }
              : undefined
          }
        >
          <PopoverTrigger
            id={triggerId}
            ref={trigger}
            data-context-stage={stage}
            render={
              <HoverCardTrigger
                delay={180}
                closeDelay={120}
                render={<Button variant="ghost" size="sm" type="button" />}
                className={cn(
                  'min-h-7 max-w-full min-w-0 justify-start gap-space-sm rounded-radius-full px-space-sm py-0 text-xs font-normal pointer-coarse:min-h-9',
                  attribution && 'ps-0',
                  mode && 'bg-fill-hover',
                )}
              />
            }
          >
            {attribution}
            <span className="inline-flex shrink-0 items-center gap-space-xs">
              <Layers3 className="size-icon-sm" aria-hidden />
              <span
                className={attribution ? '@max-sm/context:sr-only' : undefined}
              >
                {label}
              </span>
              <span
                className={cn(
                  'inline-flex min-w-4 justify-center rounded-radius-full px-space-2xs text-[0.6875rem] font-semibold tabular-nums',
                  pinned ? 'bg-accent-soft text-accent-fg' : 'bg-fill-muted',
                )}
              >
                {count}
              </span>
              <ChevronDown
                className={cn('size-icon-xs', pinned && 'rotate-180')}
                aria-hidden
              />
            </span>
          </PopoverTrigger>
        </div>
        {mode === 'preview' ? (
          <HoverCardContent side={side} {...cardProps}>
            {card}
          </HoverCardContent>
        ) : (
          <PopoverContent
            {...cardProps}
            side={mode === 'bottom' ? 'top' : side}
            align={mode === 'bottom' ? 'center' : 'start'}
            anchor={mode === 'bottom' ? phoneAnchor : undefined}
            aria-label={label}
            finalFocus={() => (transferring.current ? false : trigger.current)}
          >
            {card}
          </PopoverContent>
        )}
      </HoverCard>
    </Popover>
  )
}
