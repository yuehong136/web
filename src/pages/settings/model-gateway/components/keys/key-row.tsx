import type { TFunction } from 'i18next'
import { ChevronRight, KeyRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { GatewayCatalog, GatewayKey } from '@/api/model-gateway'
import { TableCell, TableRow } from '@/components/ui/table'
import { cn, formatRelativeTime } from '@/lib/utils'
import { scopeOfKey } from '../../catalog'
import {
  PREFIX,
  daysLeft,
  quotaPercent,
  quotaText,
  tightestQuota,
} from '../../utils'
import { UsageBar } from '../usage-bar'
import { KeyScopeCell } from './key-scope-cell'

/** The key's tile says its state: in use, switched off, or gone for good. */
const TILE = {
  active: 'bg-success-soft text-success-fg',
  disabled: 'bg-sunken text-fg-subtle',
  revoked: 'bg-danger-soft text-danger-fg',
} as const

/** "89 days left", turning to a warning within a week. */
export function expiryText(
  t: TFunction,
  key: GatewayKey,
  now: number = Date.now(),
): { text: string; tone: 'normal' | 'warning' | 'error' } {
  const days = daysLeft(key, now)
  if (days === null)
    return { text: t(`${PREFIX}.keys.neverExpires`), tone: 'normal' }
  if (days < 0) return { text: t(`${PREFIX}.keys.expired`), tone: 'error' }
  if (days === 0)
    return { text: t(`${PREFIX}.keys.expiresToday`), tone: 'warning' }
  return {
    text: t(`${PREFIX}.keys.daysLeft`, { count: days }),
    tone: days < 7 ? 'warning' : 'normal',
  }
}

export function KeyRow({
  gatewayKey: key,
  catalog,
  selected,
  compact = false,
  onSelect,
}: {
  gatewayKey: GatewayKey
  catalog: GatewayCatalog
  selected: boolean
  /** Leaves out the last-use and chevron columns beside the detail panel. */
  compact?: boolean
  onSelect: () => void
}) {
  const { t } = useTranslation()
  // A row has room for one quota: the one nearest its end, with a note of the others.
  const tightest = tightestQuota(key)
  const quota = tightest ? quotaText(t, tightest) : null
  const others = key.quotas.length - 1
  const expiry = expiryText(t, key)
  return (
    <TableRow
      data-state={selected ? 'selected' : undefined}
      className="cursor-pointer"
      onClick={onSelect}
    >
      <TableCell className="max-w-56 py-space-sm">
        <button
          type="button"
          aria-pressed={selected}
          // The name and state sit a few elements deep; say them on the control itself.
          aria-label={`${key.name}, ${t(`${PREFIX}.keyStatus.${key.status}`)}`}
          className="flex max-w-full min-w-0 rounded-radius-sm text-left outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus"
          onClick={(event) => {
            event.stopPropagation()
            onSelect()
          }}
        >
          <span className="flex max-w-full min-w-0 items-center gap-space-sm">
            <span
              className={cn(
                'grid size-7 shrink-0 place-items-center rounded-radius-md',
                TILE[key.status],
              )}
              title={t(`${PREFIX}.keyStatus.${key.status}`)}
            >
              <KeyRound className="size-icon-sm" aria-hidden="true" />
              <span className="sr-only">
                {t(`${PREFIX}.keyStatus.${key.status}`)}
              </span>
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium text-fg">
                {key.name}
              </span>
              <span className="truncate font-mono text-xs text-fg-subtle">
                {key.redacted_key}
              </span>
            </span>
          </span>
        </button>
      </TableCell>
      <TableCell className="min-w-44">
        <KeyScopeCell catalog={catalog} scope={scopeOfKey(key)} />
      </TableCell>
      <TableCell className="min-w-36">
        {tightest && quota ? (
          <div className="space-y-space-xs">
            <div className="text-sm whitespace-nowrap text-fg tabular-nums">
              {quota}
              {others > 0 ? (
                <span className="text-fg-subtle">
                  {` · ${t(`${PREFIX}.quota.others`, { count: others })}`}
                </span>
              ) : null}
            </div>
            <UsageBar
              percent={quotaPercent(tightest)}
              label={quota}
              className="max-w-40"
            />
          </div>
        ) : (
          <span className="text-sm text-fg-subtle">
            {t(`${PREFIX}.keys.noQuota`)}
          </span>
        )}
      </TableCell>
      <TableCell
        className={cn(
          'text-sm whitespace-nowrap',
          expiry.tone === 'normal' && 'text-fg-muted',
          expiry.tone === 'warning' && 'font-medium text-warning-fg',
          expiry.tone === 'error' && 'text-danger-fg',
        )}
      >
        {expiry.text}
      </TableCell>
      {compact ? null : (
        <>
          <TableCell className="text-sm whitespace-nowrap text-fg-muted">
            {key.last_used_at
              ? formatRelativeTime(new Date(key.last_used_at).getTime())
              : t(`${PREFIX}.keys.neverUsed`)}
          </TableCell>
          <TableCell className="w-8 text-fg-subtle">
            <ChevronRight className="size-icon-sm" aria-hidden="true" />
          </TableCell>
        </>
      )}
    </TableRow>
  )
}
