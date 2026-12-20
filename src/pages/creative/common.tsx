import { useTranslation } from 'react-i18next'
import { AlertCircle, X } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { APIError } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { SegmentedControl } from '@/components/ui/segmented-control'
import type { Format } from '@/api/creative-document'
import type catalog from '@/locales/en-US/creative'
import { getCurrentLanguage } from '@/locales/i18n'
import { EditError } from './timeline'

type TextKey<K> = K extends `${infer Base}_${'one' | 'other'}` ? Base : K
export type Label = TextKey<keyof typeof catalog.creative>
export function useText() {
  const { t } = useTranslation()
  return (key: Label, values?: Record<string, string | number>) =>
    t(
      'creative.' + key,
      typeof values?.n === 'number'
        ? { ...values, count: values.n }
        : (values ?? {}),
    )
}
export function message(reason: unknown) {
  if (reason instanceof APIError) {
    if (reason.status === 412) return 'revision_changed'
    if (reason.status === 401 || reason.status === 403) return 'no_access'
    if (reason.status === 408) return 'timeout'
    if (reason.status === 413 && !reason.message) return 'media_too_large'
  }
  if (
    reason instanceof Error &&
    !(reason instanceof EditError || reason instanceof APIError)
  )
    return 'fail'
  const code = reason instanceof Error ? reason.message : reason
  return typeof code === 'string' && /^[a-z_]{1,40}$/.test(code) ? code : 'fail'
}

export function Problem({
  reason,
  dismiss,
  children,
}: {
  reason: unknown
  dismiss?: () => void
  children?: ReactNode
}) {
  const { t, i18n } = useTranslation()
  const tx = useText()
  const name = 'creative.' + message(reason)
  if (!reason) return null
  return (
    <div role="alert" className="cs-problem">
      <AlertCircle className="size-icon-sm shrink-0" />
      <span>{i18n.exists(name) ? t(name) : tx('fail')}</span>
      {children}
      {dismiss && (
        <Tool label={tx('close')} onClick={dismiss}>
          <X />
        </Tool>
      )}
    </div>
  )
}

export function Tool({
  label,
  shortcut,
  children,
  active,
  ...props
}: Omit<ComponentProps<typeof Button>, 'size'> & {
  label: string
  shortcut?: string
  active?: boolean
}) {
  return (
    <Tooltip asChild content={label} shortcut={shortcut}>
      <Button
        type="button"
        size="icon-sm"
        variant={active ? 'secondary' : 'ghost'}
        aria-label={label}
        aria-pressed={active}
        {...props}
      >
        {children}
      </Button>
    </Tooltip>
  )
}

const ratios: Format[] = ['wide', 'tall', 'square']
export function Aspect({
  value,
  onChange,
  disabled,
}: {
  value: Format
  onChange: (format: Format) => void
  disabled?: boolean
}) {
  const tx = useText()
  return (
    <SegmentedControl
      aria-label={tx('ratio')}
      value={value}
      onValueChange={onChange}
      size="sm"
      options={ratios.map((r) => ({ value: r, label: tx(r), disabled }))}
    />
  )
}

export function dateTime(when: string) {
  return new Intl.DateTimeFormat(getCurrentLanguage(), {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(when))
}

export const mediaAccept =
  'image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm,.mkv,audio/mpeg,audio/wav,audio/mp4,audio/flac,audio/ogg,.m4a'
export const keyOf = (owner: string, pid?: string, bid?: string) =>
  ['creative', owner, 'project', pid ?? '', bid ?? ''] as const
