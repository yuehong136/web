import { useRef, useState, type ReactNode } from 'react'
import {
  TooltipContent,
  TooltipRoot,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { EntityAvatar, type EntityAvatarSize } from './entity-avatar'
import type { EntityKind } from './entity-kind'

export interface ResourceAvatar {
  /** Image URL, data URL or bare base64 payload. */
  src?: string | null
  /** Stable tone key, normally the entity id. */
  seed?: string | null
  icon?: ReactNode
  shape?: 'rounded' | 'circle'
  tone?: 'auto' | 'neutral' | 'kind'
  /** Kind glyph in place of the monogram when there is no image. */
  kind?: EntityKind
  /** Corner badge naming the kind (agent, knowledge, …). */
  badge?: EntityKind
}

export interface ResourceSelection {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  /** Accessible label; defaults to "Select {{name}}". */
  label?: string
  disabled?: boolean
}

/** Slots shared by `ResourceRow` and `ResourceCard`. */
export interface ResourceItemProps {
  /** Visible title; also the avatar monogram and default labels. */
  name: string
  description?: ReactNode
  /** Rendered as an `EntityAvatar` at the item's size. */
  avatar?: ResourceAvatar
  /** Non-entity glyph (file type, provider icon) in place of the avatar. */
  leading?: ReactNode
  /** Badge or lozenge describing state. */
  status?: ReactNode
  /**
   * What is happening to the item right now, e.g. its files being read. A card
   * opens from its whole face: links in here need `relative z-10`.
   */
  activity?: ReactNode
  /** Secondary facts: counts, owner, updated time. */
  meta?: ReactNode
  /** Row/card actions, e.g. an ActionMenu trigger. Always keyboard reachable. */
  actions?: ReactNode
  /** Primary action; makes the name a button. */
  onOpen?: () => void
  selection?: ResourceSelection
  /** Highlights the item as the one shown in an open Inspector. */
  current?: boolean
  className?: string
}

export function ResourceLeading({
  name,
  avatar,
  leading,
  size,
}: Pick<ResourceItemProps, 'name' | 'avatar' | 'leading'> & {
  size: EntityAvatarSize
}) {
  if (leading) return <span className="flex shrink-0">{leading}</span>
  if (!avatar) return null
  return <EntityAvatar name={name} size={size} {...avatar} />
}

function clipped(element: HTMLElement | null) {
  return (
    element &&
    (element.scrollWidth > element.clientWidth ||
      element.scrollHeight > element.clientHeight)
  )
}

/** A stretched card action covers the description as well as the title. */
export function ResourceName({
  name,
  onOpen,
  className,
}: {
  name: string
  onOpen?: () => void
  className?: string
}) {
  const title = useRef<HTMLButtonElement>(null)
  const [hint, setHint] = useState('')
  if (!onOpen)
    return (
      <ResourceText className={cn('truncate', className)} slot="resource-name">
        {name}
      </ResourceText>
    )
  function measure() {
    const description =
      title.current
        ?.closest('article')
        ?.querySelector<HTMLElement>('[data-slot="resource-description"]') ??
      null
    const parts = [
      clipped(title.current) && name,
      clipped(description) && description?.textContent,
    ].filter(Boolean)
    setHint(parts.join('\n'))
    return parts.length > 0
  }
  return (
    <TooltipRoot canOpen={measure}>
      <TooltipTrigger asChild>
        <button
          ref={title}
          type="button"
          data-slot="resource-name"
          onClick={onOpen}
          className={cn(
            'max-w-full truncate rounded-radius-sm text-left outline-hidden hover:underline focus-visible:ring-2 focus-visible:ring-line-focus',
            className,
          )}
        >
          {name}
        </button>
      </TooltipTrigger>
      <TooltipContent className="wrap-anywhere">{hint}</TooltipContent>
    </TooltipRoot>
  )
}

export function ResourceText({
  children,
  className,
  slot = 'resource-description',
}: {
  children: ReactNode
  className: string
  slot?: string
}) {
  const text = useRef<HTMLSpanElement>(null)
  if (typeof children !== 'string')
    return (
      <span data-slot={slot} className={className}>
        {children}
      </span>
    )
  return (
    <TooltipRoot canOpen={() => !!clipped(text.current)}>
      <TooltipTrigger asChild>
        <span ref={text} tabIndex={0} className={className} data-slot={slot}>
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent className="wrap-anywhere">{children}</TooltipContent>
    </TooltipRoot>
  )
}

/** A small rounded fact on a card: a provider logo plus model, a count… */
export function ResourceChip({
  icon,
  children,
  className,
}: {
  icon?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <span
      data-slot="resource-chip"
      className={cn(
        'inline-flex h-5.5 max-w-full min-w-0 items-center gap-space-2xs rounded-full border border-line-subtle bg-sunken px-space-sm text-xs text-fg-muted',
        className,
      )}
    >
      {icon ? (
        <span className="flex shrink-0 [&_svg]:size-3">{icon}</span>
      ) : null}
      <span className="truncate">{children}</span>
    </span>
  )
}
