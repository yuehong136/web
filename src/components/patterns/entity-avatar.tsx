import * as React from 'react'
import { AvatarPrimitive } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'
import {
  ENTITY_KIND_ICON,
  ENTITY_KIND_TONE,
  type EntityKind,
} from './entity-kind'

/**
 * One avatar for apps, agents, knowledge bases, search apps, memories, users,
 * teams and chat roles. The image wins when it loads; otherwise a monogram (or
 * the given icon) sits on a stable categorical tint whose foreground is solved
 * for WCAG AA in both themes (`avatar-{1..8}-*`).
 */

// Static class strings so Tailwind can see every tone.
const TONES = [
  'bg-avatar-1-bg text-avatar-1-fg',
  'bg-avatar-2-bg text-avatar-2-fg',
  'bg-avatar-3-bg text-avatar-3-fg',
  'bg-avatar-4-bg text-avatar-4-fg',
  'bg-avatar-5-bg text-avatar-5-fg',
  'bg-avatar-6-bg text-avatar-6-fg',
  'bg-avatar-7-bg text-avatar-7-fg',
  'bg-avatar-8-bg text-avatar-8-fg',
] as const

const NEUTRAL_TONE = 'bg-sunken text-fg-muted'

const SIZES = {
  '2xs': 'size-4 text-[0.5625rem] [&_svg]:size-2.5',
  xs: 'size-5 text-[0.6875rem] [&_svg]:size-3',
  sm: 'size-6 text-xs [&_svg]:size-3.5',
  md: 'size-8 text-sm [&_svg]:size-4',
  lg: 'size-10 text-base [&_svg]:size-5',
  xl: 'size-12 text-lg [&_svg]:size-6',
  '2xl': 'size-16 text-2xl [&_svg]:size-8',
} as const

// Rounded tiles keep their corner proportional to the tile.
const RADII: Record<EntityAvatarSize, string> = {
  '2xs': 'rounded-radius-sm',
  xs: 'rounded-radius-sm',
  sm: 'rounded-radius-sm',
  md: 'rounded-radius-md',
  lg: 'rounded-radius-lg',
  xl: 'rounded-radius-lg',
  '2xl': 'rounded-radius-xl',
}

export type EntityAvatarSize = keyof typeof SIZES

// Kind badges only from `sm` up; smaller avatars have no room for one.
const BADGES: Partial<Record<EntityAvatarSize, string>> = {
  sm: 'size-3 [&_svg]:size-2',
  md: 'size-3.5 [&_svg]:size-2.5',
  lg: 'size-4 [&_svg]:size-2.5',
  xl: 'size-[1.125rem] [&_svg]:size-3',
  '2xl': 'size-5 [&_svg]:size-3.5',
}

export interface EntityAvatarProps extends Omit<
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Root>,
  'children'
> {
  /** Display name; drives the monogram and, without `seed`, the tone. */
  name?: string | null
  /** Image URL, data URL or bare base64 payload. */
  src?: string | null
  /** Stable key for the tone (for example the id), so renames keep the color. */
  seed?: string | null
  size?: EntityAvatarSize
  /** Rounded tiles for things; circles for people and chat roles. */
  shape?: 'rounded' | 'circle'
  /** Shown instead of the monogram, e.g. a Bot icon for an unnamed assistant. */
  icon?: React.ReactNode
  /**
   * `neutral` drops the categorical tint (anonymous users, generic roles);
   * `kind` uses the tint of `kind` (or `badge`) instead of the seed's.
   */
  tone?: 'auto' | 'neutral' | 'kind'
  /** Shows the kind's glyph instead of the monogram when there is no image. */
  kind?: EntityKind
  /** A small corner badge naming the entity's kind (agent, knowledge, …). */
  badge?: EntityKind
  /** Adds role="img" and a label; leave false when the name is shown next to it. */
  labelled?: boolean
}

/** FNV-1a: cheap, stable and well spread for short strings. */
export function getEntityToneIndex(key: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0) % TONES.length
}

let graphemes: Intl.Segmenter | undefined

/**
 * Latin letters, kana, Han and Hangul syllables: a character of these ranges
 * is a whole grapheme when the next one is of these ranges too, or missing.
 * Combining marks, joiners, variation selectors, jamo and emoji lie outside.
 */
const PLAIN_START =
  /^[ -\u02ff\u3041-\u3096\u30a1-\u30fa\u4e00-\u9fff\uac00-\ud7a3](?![^ -\u02ff\u3041-\u3096\u30a1-\u30fa\u4e00-\u9fff\uac00-\ud7a3])/

/** First grapheme of the name, so emoji and CJK names stay intact. */
export function getEntityMonogram(name?: string | null): string {
  const text = name?.trim()
  if (!text) return ''
  // The first segmenter loads its Unicode data: 20 ms on a fast desktop, during
  // the first render of every page. Most names do not need one.
  if (PLAIN_START.test(text)) return text.charAt(0).toLocaleUpperCase()
  graphemes ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  const first = graphemes.segment(text)[Symbol.iterator]().next().value
  return (first?.segment ?? '').toLocaleUpperCase()
}

/** Accepts URLs and the bare base64 icons some endpoints return. */
export function resolveAvatarSrc(src?: string | null): string | undefined {
  const value = src?.trim()
  if (!value) return undefined
  return /^(data:|https?:|blob:|\/)/i.test(value)
    ? value
    : `data:image/png;base64,${value}`
}

export function EntityAvatar({
  name,
  src,
  seed,
  size = 'md',
  shape = 'rounded',
  icon,
  tone = 'auto',
  kind,
  badge,
  labelled = false,
  className,
  ...props
}: EntityAvatarProps) {
  const monogram = getEntityMonogram(name)
  const key = seed?.trim() || name?.trim() || ''
  const kindTone = kind ?? badge
  const toneClass =
    tone === 'kind' && kindTone
      ? TONES[ENTITY_KIND_TONE[kindTone]]
      : tone === 'neutral' || !key
        ? NEUTRAL_TONE
        : TONES[getEntityToneIndex(key)]
  const imageSrc = resolveAvatarSrc(src)
  const KindIcon = kind ? ENTITY_KIND_ICON[kind] : null
  const BadgeIcon = badge ? ENTITY_KIND_ICON[badge] : null

  const avatar = (
    <AvatarPrimitive.Root
      data-slot="entity-avatar"
      role={labelled ? 'img' : undefined}
      aria-label={labelled ? (name ?? undefined) : undefined}
      aria-hidden={labelled ? undefined : true}
      className={cn(
        'relative inline-flex shrink-0 overflow-hidden align-middle font-semibold select-none',
        // A hairline ring keeps white logos and pale tints from melting into
        // the surface behind them.
        'after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-line-subtle after:ring-inset',
        SIZES[size],
        shape === 'circle' ? 'rounded-full' : RADII[size],
        className,
      )}
      {...props}
    >
      {imageSrc ? (
        <AvatarPrimitive.Image
          src={imageSrc}
          alt=""
          className="size-full object-cover"
        />
      ) : null}
      <AvatarPrimitive.Fallback
        delay={imageSrc ? 300 : undefined}
        className={cn(
          'flex size-full items-center justify-center leading-none',
          toneClass,
        )}
      >
        {icon ?? (KindIcon ? <KindIcon aria-hidden /> : monogram)}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  )
  if (!BadgeIcon || !badge || !BADGES[size]) return avatar

  // The badge sits outside the clipped avatar, cut out of the surface by a ring.
  return (
    <span
      data-slot="entity-avatar-badge-anchor"
      className="relative inline-flex shrink-0 align-middle"
    >
      {avatar}
      <span
        aria-hidden
        className={cn(
          'absolute -right-1 -bottom-1 flex items-center justify-center rounded-radius-sm ring-2 ring-surface',
          TONES[ENTITY_KIND_TONE[badge]],
          BADGES[size],
        )}
      >
        <BadgeIcon />
      </span>
    </span>
  )
}
