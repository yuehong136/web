import type { TFunction } from 'i18next'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { GatewayLog } from '@/api/model-gateway'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { RecordRow } from '@/components/patterns/record-list'
import { TableCell, TableRow } from '@/components/ui/table'
import { getCurrentLanguage } from '@/locales/i18n'
import { cn } from '@/lib/utils'
import { clientLogo } from '../../client-setup'
import {
  PREFIX,
  clientLabel,
  endpointLabel,
  errorCodeOf,
  formatCount,
  formatDuration,
  formatInstant,
  audioSeconds,
  logFailed,
  textCharacters,
} from '../../utils'
import { formatCost } from '../../pricing'
import { retriesOf } from '../../routing'
import { StatusCode } from '../status-code'

/**
 * "1,204 → 386", "2,048 in" for embeddings, "8 s of audio" for speech charged
 * by time, "53 characters" for a text whose reading was counted in nothing
 * else, or "Unknown".
 */
export function usageText(t: TFunction, log: GatewayLog): string {
  const heard = audioSeconds(log)
  if (heard !== null && log.total_tokens === null)
    return t(`${PREFIX}.logs.usageAudio`, {
      duration: formatDuration(heard * 1000),
    })
  const characters = textCharacters(log)
  if (characters !== null && log.total_tokens === null)
    return t(`${PREFIX}.logs.usageCharacters`, {
      characters: formatCount(characters),
    })
  if (log.prompt_tokens === null && log.completion_tokens === null)
    return log.total_tokens === null
      ? t(`${PREFIX}.common.unknown`)
      : formatCount(log.total_tokens)
  if (log.completion_tokens === null)
    return t(`${PREFIX}.logs.usageInput`, {
      prompt: formatCount(log.prompt_tokens ?? 0),
    })
  return t(`${PREFIX}.logs.usageValue`, {
    prompt: log.prompt_tokens === null ? '-' : formatCount(log.prompt_tokens),
    completion: formatCount(log.completion_tokens),
  })
}

/**
 * The time of day for today's calls; earlier ones lead with their date, so a
 * 7 or 30 day list never shows two days as one.
 */
export function rowTime(value: string | null, now: Date = new Date()): string {
  if (!value) return '-'
  const date = new Date(value)
  const sameDay = date.toDateString() === now.toDateString()
  return new Intl.DateTimeFormat(getCurrentLanguage(), {
    ...(sameDay ? {} : { month: '2-digit', day: '2-digit' }),
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)
}

const costText = (t: TFunction, log: GatewayLog) =>
  log.cost === null || log.cost === undefined
    ? t(`${PREFIX}.common.empty`)
    : formatCost(log.cost)

const rowLabel = (t: TFunction, log: GatewayLog) =>
  t(`${PREFIX}.logs.rowLabel`, {
    time: formatInstant(log.started_at) ?? '',
    key: log.key_name,
    model: log.model ?? '',
    status: log.status_code,
  })

/** What went wrong with a call, and how loudly to say it. */
function FailureCode({ log }: { log: GatewayLog }) {
  return (
    <span
      className={cn(
        'font-mono text-xs',
        log.status_code >= 500 ? 'text-danger-fg' : 'text-warning-fg',
      )}
    >
      {errorCodeOf(log)}
    </span>
  )
}

/** The same call as a list item on a phone. */
export function LogRecord({
  log,
  selected,
  onSelect,
}: {
  log: GatewayLog
  selected: boolean
  onSelect: () => void
}) {
  const { t } = useTranslation()
  const column = (key: string) => t(`${PREFIX}.logs.columns.${key}`)
  const failed = logFailed(log) && errorCodeOf(log) !== null
  return (
    <RecordRow
      title={log.model ?? log.key_name}
      label={rowLabel(t, log)}
      status={<StatusCode code={log.status_code} />}
      active={selected}
      onOpen={onSelect}
      facts={[
        failed && { key: 'failure', value: <FailureCode log={log} /> },
        {
          key: 'time',
          label: column('time'),
          value: rowTime(log.started_at),
        },
        {
          key: 'duration',
          label: column('duration'),
          value: formatDuration(log.duration_ms),
        },
        (!failed || log.total_tokens !== null) && {
          key: 'usage',
          label: column('usage'),
          value: usageText(t, log),
        },
        { key: 'cost', label: column('cost'), value: costText(t, log) },
        { key: 'key', label: column('key'), value: log.key_name },
      ]}
    />
  )
}

export function LogRow({
  log,
  peakDuration,
  selected,
  onSelect,
}: {
  log: GatewayLog
  /** The slowest call on the page, the full width of the duration bar. */
  peakDuration: number
  selected: boolean
  onSelect: () => void
}) {
  const { t } = useTranslation()
  const failure = logFailed(log) ? errorCodeOf(log) : null
  const client = clientLabel(log)
  const logo = log.client ? clientLogo(log.client) : null
  return (
    <TableRow
      data-state={selected ? 'selected' : undefined}
      className="cursor-pointer"
      onClick={onSelect}
    >
      <TableCell className="py-space-sm whitespace-nowrap">
        <button
          type="button"
          aria-pressed={selected}
          aria-label={rowLabel(t, log)}
          title={formatInstant(log.started_at) ?? undefined}
          className="rounded-radius-sm font-mono text-xs text-fg-muted outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus"
          onClick={(event) => {
            event.stopPropagation()
            onSelect()
          }}
        >
          {rowTime(log.started_at)}
        </button>
      </TableCell>
      <TableCell>
        <StatusCode code={log.status_code} />
      </TableCell>
      <TableCell className="max-w-44">
        <div className="truncate text-sm text-fg">{log.key_name}</div>
        {client ? (
          <div className="flex items-center gap-space-2xs text-xs text-fg-subtle">
            {logo ? (
              <ProviderLogo provider={logo} size="xs" tile={false} />
            ) : null}
            <span className="truncate">{client}</span>
          </div>
        ) : null}
      </TableCell>
      <TableCell className="max-w-56">
        <div className="truncate font-mono text-sm text-fg">
          {log.model ?? '-'}
        </div>
        <div className="text-xs text-fg-subtle">
          {endpointLabel(t, log)}
          {retriesOf(log) > 0
            ? ` · ${t(`${PREFIX}.logs.retried`, { count: retriesOf(log) })}`
            : ''}
        </div>
      </TableCell>
      <TableCell className="text-sm whitespace-nowrap text-fg-muted tabular-nums">
        {failure && log.total_tokens === null ? (
          // A failed call has no usage; what went wrong is the useful thing here.
          <FailureCode log={log} />
        ) : (
          usageText(t, log)
        )}
      </TableCell>
      <TableCell className="text-right text-sm whitespace-nowrap text-fg-muted tabular-nums">
        {costText(t, log)}
      </TableCell>
      <TableCell className="text-sm whitespace-nowrap text-fg-muted tabular-nums">
        <div className="flex items-center justify-end gap-space-sm">
          <span
            aria-hidden="true"
            className="h-1 w-10 overflow-hidden rounded-radius-full bg-fill-pressed"
          >
            <span
              className={cn(
                'block h-full rounded-radius-full',
                logFailed(log) ? 'bg-fg-subtle' : 'bg-accent-solid',
              )}
              style={{
                width: `${peakDuration > 0 ? Math.max((log.duration_ms / peakDuration) * 100, 4) : 0}%`,
              }}
            />
          </span>
          <span className="min-w-12 text-right">
            {formatDuration(log.duration_ms)}
          </span>
        </div>
      </TableCell>
      <TableCell className="w-8 text-fg-subtle">
        <ChevronRight className="size-icon-sm" aria-hidden="true" />
      </TableCell>
    </TableRow>
  )
}
