import type { ReactNode } from 'react'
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

/** The title, as a button when the item has a primary action. */
export function ResourceName({
  name,
  onOpen,
  className,
}: {
  name: string
  onOpen?: () => void
  className?: string
}) {
  if (!onOpen)
    return (
      <span data-slot="resource-name" className={cn('truncate', className)}>
        {name}
      </span>
    )
  return (
    <button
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
