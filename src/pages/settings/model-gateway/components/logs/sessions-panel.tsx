import type { ReactNode } from 'react'
import type { TFunction } from 'i18next'
import { ChevronRight, MessagesSquare, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { isMissingRouteError } from '@/api/legacy-fallback'
import {
  GATEWAY_WINDOWS,
  type GatewayKey,
  type GatewaySession,
  type GatewayWindow,
} from '@/api/model-gateway'
import {
  FilterChip,
  PageEmptyState,
  PageErrorState,
  PageLoadingState,
  Pager,
} from '@/components/patterns'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { RecordList, RecordRow } from '@/components/patterns/record-list'
import { ToolbarRow } from '@/components/patterns/toolbar-row'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useIsPhone } from '@/hooks/use-media-query'
import { useFetchGatewaySessions } from '@/hooks/use-model-gateway-request'
import { cn } from '@/lib/utils'
import { KNOWN_LOG_CLIENTS, clientLogo } from '../../client-setup'
import { formatCost } from '../../pricing'
import {
  PREFIX,
  clientLabel,
  formatCompact,
  formatCount,
  formatInstant,
  formatPercent,
  formatSpan,
  shortId,
} from '../../utils'
import { rowTime } from './log-row'
import { LOG_PAGE_SIZE, sessionQueryOf, useLogFilters } from './use-log-filters'

const SESSIONS = `${PREFIX}.logs.sessions`

/** From the first call of a session to its latest, or `null` for a single call. */
function span(session: GatewaySession): number | null {
  if (!session.started_at || !session.last_at) return null
  const elapsed =
    new Date(session.last_at).getTime() - new Date(session.started_at).getTime()
  return elapsed > 0 ? elapsed : null
}

const rowLabel = (t: TFunction, session: GatewaySession) =>
  t(`${SESSIONS}.rowLabel`, {
    client: clientLabel(session) ?? t(`${SESSIONS}.unknownClient`),
    key: session.key_name,
    time: formatInstant(session.last_at) ?? '',
  })

/** Calls made in the session, and how many of them failed. */
function Calls({ session }: { session: GatewaySession }) {
  const { t } = useTranslation()
  return (
    <>
      {t(`${SESSIONS}.requests`, { count: session.requests })}
      {session.errors > 0 ? (
        <span className="text-warning-fg">
          {' · '}
          {t(`${SESSIONS}.errors`, { count: session.errors })}
        </span>
      ) : null}
    </>
  )
}

/** The same session as a list item on a phone. */
function SessionRecord({
  session,
  onOpen,
}: {
  session: GatewaySession
  onOpen: () => void
}) {
  const { t } = useTranslation()
  const logo = session.client ? clientLogo(session.client) : null
  const elapsed = span(session)
  return (
    <RecordRow
      title={clientLabel(session) ?? t(`${SESSIONS}.unknownClient`)}
      label={rowLabel(t, session)}
      leading={
        logo ? <ProviderLogo provider={logo} size="xs" tile={false} /> : null
      }
      status={
        <span className="text-xs text-fg-muted tabular-nums">
          <Calls session={session} />
        </span>
      }
      onOpen={onOpen}
      facts={[
        {
          key: 'time',
          label: t(`${SESSIONS}.columns.lastActive`),
          value: rowTime(session.last_at),
        },
        elapsed !== null && {
          key: 'span',
          label: t(`${SESSIONS}.columns.span`),
          value: formatSpan(elapsed),
        },
        {
          key: 'tokens',
          value: t(`${SESSIONS}.tokenCount`, {
            value: formatCompact(session.total_tokens),
          }),
        },
        session.cost !== null && {
          key: 'cost',
          label: t(`${PREFIX}.logs.columns.cost`),
          value: formatCost(session.cost),
        },
        {
          key: 'key',
          label: t(`${PREFIX}.logs.columns.key`),
          value: session.key_name,
        },
      ]}
    />
  )
}

function SessionRow({
  session,
  onOpen,
}: {
  session: GatewaySession
  onOpen: () => void
}) {
  const { t } = useTranslation()
  const client = clientLabel(session)
  const logo = session.client ? clientLogo(session.client) : null
  const cached =
    session.prompt_tokens > 0
      ? session.cache_read_input_tokens / session.prompt_tokens
      : 0
  const elapsed = span(session)
  return (
    <TableRow className="cursor-pointer" onClick={onOpen}>
      <TableCell className="py-space-sm whitespace-nowrap">
        <button
          type="button"
          aria-label={rowLabel(t, session)}
          title={formatInstant(session.last_at) ?? undefined}
          className="rounded-radius-sm font-mono text-xs text-fg-muted outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus"
          onClick={(event) => {
            event.stopPropagation()
            onOpen()
          }}
        >
          {rowTime(session.last_at)}
        </button>
      </TableCell>
      <TableCell className="max-w-52">
        <div className="flex items-center gap-space-xs text-sm text-fg">
          {logo ? (
            <ProviderLogo provider={logo} size="xs" tile={false} />
          ) : null}
          <span className="truncate">
            {client ?? t(`${SESSIONS}.unknownClient`)}
          </span>
        </div>
        <div
          className="truncate font-mono text-xs text-fg-subtle"
          title={session.session_id}
        >
          {shortId(session.session_id)}
        </div>
      </TableCell>
      <TableCell className="max-w-40 truncate text-sm text-fg">
        {session.key_name}
      </TableCell>
      <TableCell className="max-w-56">
        <div
          className="truncate font-mono text-sm text-fg"
          title={session.models.join(', ')}
        >
          {session.models.join(', ') || t(`${PREFIX}.common.empty`)}
        </div>
      </TableCell>
      <TableCell className="text-sm whitespace-nowrap text-fg-muted tabular-nums">
        <Calls session={session} />
      </TableCell>
      <TableCell className="text-sm whitespace-nowrap text-fg-muted tabular-nums">
        <span title={formatCount(session.total_tokens)}>
          {formatCompact(session.total_tokens)}
        </span>
        {cached > 0 ? (
          <span className="text-fg-subtle">
            {' · '}
            {t(`${SESSIONS}.cached`, { value: formatPercent(cached, 0) })}
          </span>
        ) : null}
      </TableCell>
      <TableCell className="text-right text-sm whitespace-nowrap text-fg-muted tabular-nums">
        {session.cost === null
          ? t(`${PREFIX}.common.empty`)
          : formatCost(session.cost)}
      </TableCell>
      <TableCell className="text-right text-sm whitespace-nowrap text-fg-muted tabular-nums">
        {elapsed === null ? t(`${PREFIX}.common.empty`) : formatSpan(elapsed)}
      </TableCell>
      <TableCell className="w-8 text-fg-subtle">
        <ChevronRight className="size-icon-sm" aria-hidden="true" />
      </TableCell>
    </TableRow>
  )
}

interface SessionsPanelProps {
  keys: GatewayKey[]
  /** The switch between the calls and the sessions, shown first in the filter row. */
  viewSwitch: ReactNode
}

/**
 * The request log by client session: what each run of a coding agent added up
 * to. Opening a session shows its calls.
 */
export function SessionsPanel({ keys, viewSwitch }: SessionsPanelProps) {
  const { t } = useTranslation()
  const phone = useIsPhone()
  const { filters, setFilters, setPage } = useLogFilters()
  const sessionsQuery = useFetchGatewaySessions(sessionQueryOf(filters), true)
  const sessions = sessionsQuery.data?.items ?? []
  const total = sessionsQuery.data?.total ?? 0
  const keyOptions = keys.map((key) => ({ value: key.id, label: key.name }))
  if (filters.keyId && !keys.some((key) => key.id === filters.keyId))
    keyOptions.push({ value: filters.keyId, label: filters.keyId })

  const open = (session: GatewaySession) =>
    setFilters({
      view: 'calls',
      sessionId: session.session_id,
      keyId: session.key_id,
    })

  let body
  if (sessionsQuery.isPending) body = <PageLoadingState compact />
  else if (isMissingRouteError(sessionsQuery.error))
    // A server from before sessions were summed up.
    body = (
      <PageEmptyState
        compact
        title={t(`${SESSIONS}.unsupported`)}
        description={t(`${SESSIONS}.unsupportedDescription`)}
        icon={<MessagesSquare className="size-icon-lg" aria-hidden="true" />}
      />
    )
  else if (sessionsQuery.isError && !sessionsQuery.data)
    body = (
      <PageErrorState
        compact
        titleAs="h3"
        title={t(`${SESSIONS}.loadFailed`)}
        retryLabel={t('common.retry')}
        onRetry={() => void sessionsQuery.refetch()}
      />
    )
  else if (sessions.length === 0)
    body = (
      <PageEmptyState
        compact
        title={t(`${SESSIONS}.empty`)}
        description={t(`${SESSIONS}.emptyDescription`)}
        icon={<MessagesSquare className="size-icon-lg" aria-hidden="true" />}
      />
    )
  else
    body = (
      <>
        {phone ? (
          <RecordList
            framed
            label={t(`${SESSIONS}.label`)}
            aria-busy={sessionsQuery.isPlaceholderData || undefined}
          >
            {sessions.map((session) => (
              <SessionRecord
                key={`${session.session_id}:${session.key_id}`}
                session={session}
                onOpen={() => open(session)}
              />
            ))}
          </RecordList>
        ) : (
          <Table
            aria-label={t(`${SESSIONS}.label`)}
            aria-busy={sessionsQuery.isPlaceholderData || undefined}
            wrapperClassName="rounded-radius-lg border border-line-subtle"
          >
            <TableHeader className="bg-sunken">
              <TableRow>
                <TableHead>{t(`${SESSIONS}.columns.lastActive`)}</TableHead>
                <TableHead>{t(`${SESSIONS}.columns.client`)}</TableHead>
                <TableHead>{t(`${PREFIX}.logs.columns.key`)}</TableHead>
                <TableHead>{t(`${PREFIX}.logs.columns.model`)}</TableHead>
                <TableHead>{t(`${SESSIONS}.columns.calls`)}</TableHead>
                <TableHead>{t(`${SESSIONS}.columns.tokens`)}</TableHead>
                <TableHead className="text-right">
                  {t(`${PREFIX}.logs.columns.cost`)}
                </TableHead>
                <TableHead className="text-right">
                  {t(`${SESSIONS}.columns.span`)}
                </TableHead>
                <TableHead className="w-8">
                  <span className="sr-only">{t(`${PREFIX}.common.more`)}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.map((session) => (
                <SessionRow
                  key={`${session.session_id}:${session.key_id}`}
                  session={session}
                  onOpen={() => open(session)}
                />
              ))}
            </TableBody>
          </Table>
        )}
        <Pager
          className="self-end"
          page={filters.page}
          pageSize={LOG_PAGE_SIZE}
          total={total}
          onPageChange={setPage}
        />
      </>
    )

  return (
    <div className="flex flex-col gap-space-md">
      <div className="flex flex-wrap items-center gap-space-sm">
        {viewSwitch}
        <ToolbarRow
          after={
            <Button
              size="icon-sm"
              variant="ghost"
              className="ml-auto"
              aria-label={t(`${PREFIX}.logs.refresh`)}
              title={t(`${PREFIX}.logs.refresh`)}
              onClick={() => void sessionsQuery.refetch()}
            >
              <RefreshCw
                className={cn(
                  'size-icon-sm',
                  sessionsQuery.isFetching &&
                    'animate-spin motion-reduce:animate-none',
                )}
                aria-hidden="true"
              />
            </Button>
          }
        >
          <FilterChip
            filter={{
              key: 'range',
              label: t(`${PREFIX}.logs.range`),
              selection: 'single',
              value: [String(filters.range)],
              options: GATEWAY_WINDOWS.map((days) => ({
                value: String(days),
                label: t(`${PREFIX}.logs.ranges.${days}`),
              })),
            }}
            onChange={([value]) =>
              setFilters({
                range: value ? (Number(value) as GatewayWindow) : undefined,
              })
            }
          />
          <FilterChip
            filter={{
              key: 'key',
              label: t(`${PREFIX}.logs.key`),
              selection: 'single',
              value: filters.keyId ? [filters.keyId] : [],
              options: keyOptions,
            }}
            onChange={([value]) => setFilters({ keyId: value ?? null })}
          />
          <FilterChip
            filter={{
              key: 'client',
              label: t(`${PREFIX}.logs.client`),
              selection: 'single',
              value: filters.client ? [filters.client] : [],
              options: [
                ...new Set([
                  ...KNOWN_LOG_CLIENTS,
                  ...(filters.client ? [filters.client] : []),
                ]),
              ].map((name) => ({ value: name, label: name })),
            }}
            onChange={([value]) => setFilters({ client: value ?? null })}
          />
        </ToolbarRow>
      </div>
      {body}
    </div>
  )
}
