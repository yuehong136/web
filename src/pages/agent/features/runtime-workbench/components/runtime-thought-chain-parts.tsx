import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Badge, badgeLook } from '@/components/ui/badge'
import { useScrollableRegion } from '@/hooks/use-scrollable-region'
import { cn } from '@/lib/utils'
import {
  Bot,
  Braces,
  CircleCheck,
  CircleHelp,
  Database,
  GitBranch,
  Loader2,
  OctagonAlert,
  Wrench,
  XCircle,
} from 'lucide-react'

export const STATUS_LABEL_KEY_MAP: Record<string, string> = {
  loading: 'agent.runtime.running',
  success: 'agent.runtime.success',
  error: 'agent.runtime.error',
  abort: 'agent.runtimePanel.progress.observed',
}

export const STATUS_BADGE_MAP: Record<
  string,
  'success' | 'destructive' | 'warning' | 'outline'
> = {
  loading: 'warning',
  success: 'success',
  error: 'destructive',
  abort: 'outline',
}

export const ACTION_BADGE_MAP: Record<
  string,
  'blue' | 'purple' | 'orange' | 'green' | 'secondary'
> = {
  action: 'purple',
  tool: 'blue',
  control: 'orange',
  data: 'green',
  system: 'secondary',
}

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null
}

export const formatElapsedTime = (elapsedTime?: number) => {
  if (elapsedTime === undefined || elapsedTime < 0.000001) {
    return undefined
  }

  return `${Number(elapsedTime.toFixed(3))}s`
}

export const stringifyValue = (value: unknown) => {
  if (value === undefined || value === null || value === '') {
    return ''
  }

  if (typeof value === 'string') {
    return value
  }

  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export const summarizeValue = (
  value: unknown,
  fallback: string,
  t: TFunction,
) => {
  if (value === undefined || value === null || value === '') {
    return fallback
  }

  if (Array.isArray(value)) {
    return t('agent.runtimePanel.thoughtChain.itemCount', {
      count: value.length,
    })
  }

  if (isRecord(value)) {
    const rawKeys = Object.keys(value)
    const keys = rawKeys.filter((key) => !key.startsWith('_'))
    if (!keys.length) {
      return rawKeys.length
        ? t('agent.runtimePanel.thoughtChain.systemMetadata')
        : fallback
    }

    const preview = keys.slice(0, 3).join(', ')
    return keys.length > 3
      ? t('agent.runtimePanel.thoughtChain.fieldSummary', {
          count: keys.length,
          preview,
        })
      : preview
  }

  return String(value).slice(0, 80)
}

export const getActionIcon = (kind: string) => {
  if (kind === 'tool') {
    return Wrench
  }

  if (kind === 'control') {
    return GitBranch
  }

  if (kind === 'data') {
    return Database
  }

  if (kind === 'system') {
    return Braces
  }

  return Bot
}

const STATUS_ICONS: Record<string, typeof Loader2> = {
  loading: Loader2,
  success: CircleCheck,
  error: OctagonAlert,
  abort: CircleHelp,
}

export const getStatusIcon = (status: string) => STATUS_ICONS[status] || XCircle

export function RuntimeThoughtPayload({
  label,
  value,
  tone = 'default',
}: {
  label: string
  value: unknown
  tone?: 'default' | 'error'
}) {
  const content = stringifyValue(value)
  const region = useScrollableRegion<HTMLPreElement>(label, content)
  if (!content) return null
  const error = tone === 'error'
  const emptyObject = !error && isRecord(value) && !Object.keys(value).length
  return (
    <div
      className={cn(
        'min-w-0 rounded-radius-md px-space-sm py-space-xs text-xs',
        error ? 'bg-danger-soft text-danger-fg' : 'bg-sunken text-fg-muted',
        emptyObject ? 'flex items-baseline gap-space-sm' : 'space-y-space-xs',
      )}
    >
      <div className="font-medium">{label}</div>
      <pre
        {...region}
        className="max-h-44 max-w-full scroll-my-space-sm overflow-auto rounded-radius-sm [overflow-wrap:anywhere] whitespace-pre-wrap focus-ring"
      >
        {isRecord(value) ? <code>{content}</code> : content}
      </pre>
    </div>
  )
}

export function RuntimeStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation()
  const labelKey = STATUS_LABEL_KEY_MAP[status]
  const StatusIcon = STATUS_ICONS[status] || XCircle

  return (
    <Badge {...badgeLook(STATUS_BADGE_MAP[status])} className="gap-space-xs">
      <StatusIcon
        className={
          status === 'loading'
            ? 'size-3 animate-spin motion-reduce:animate-none'
            : 'size-3'
        }
      />
      {labelKey ? t(labelKey) : null}
    </Badge>
  )
}
