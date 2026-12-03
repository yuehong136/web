import { useTranslation } from 'react-i18next'
import type { GatewayLog } from '@/api/model-gateway'
import { Button } from '@/components/ui/button'
import { useFetchGatewayLogs } from '@/hooks/use-model-gateway-request'
import { CLIENT_LOG_NAMES, type GatewayClient } from '../../client-setup'
import {
  PREFIX,
  clientLabel,
  errorCodeOf,
  formatInstant,
  logFailed,
} from '../../utils'
import { logQueryOf } from '../logs/use-log-filters'
import { StatusDot } from '../status-dot'

const CLIENTS = `${PREFIX}.clients`

/**
 * The latest call a client made; `live` asks again every few seconds. A
 * server that does not log clients ignores the filter and answers with any
 * call, so the answer only counts when it names this client.
 */
export function useClientLastCall(
  client: GatewayClient,
  keyId?: string,
  live = false,
): { last: GatewayLog | null; pending: boolean } {
  const name = CLIENT_LOG_NAMES[client]
  const query = {
    ...logQueryOf({
      range: 30,
      keyId: keyId ?? null,
      model: null,
      outcome: null,
      statusCode: null,
      endUser: null,
      client: name,
      sessionId: null,
      view: 'calls',
      page: 1,
    }),
    page_size: 1,
  }
  const logsQuery = useFetchGatewayLogs(query, live)
  const last = logsQuery.data?.items[0]
  return {
    last: last?.client === name ? last : null,
    pending: logsQuery.isPending,
  }
}

interface ClientSeenProps {
  client: GatewayClient
  /** Only calls made with this key count. */
  keyId?: string
  onViewLogs?: () => void
}

/** Whether the client has got through yet: the last step of setting it up. */
export function ClientSeen({ client, keyId, onViewLogs }: ClientSeenProps) {
  const { t } = useTranslation()
  // Waiting for the first call is the point here, so this one keeps asking.
  const { last, pending } = useClientLastCall(client, keyId, true)
  if (pending) return null
  const failed = last ? logFailed(last) : false
  return (
    <div
      className="flex flex-wrap items-center gap-x-space-md gap-y-space-2xs"
      aria-live="polite"
      data-testid={`client-seen-${client}`}
    >
      {last ? (
        <StatusDot
          tone={failed ? 'warning' : 'success'}
          className="whitespace-normal"
        >
          {failed
            ? t(`${CLIENTS}.seenFailed`, {
                client: clientLabel(last),
                status: last.status_code,
                code: errorCodeOf(last) ?? '',
                time: formatInstant(last.started_at),
              })
            : t(`${CLIENTS}.seen`, {
                client: clientLabel(last),
                model: last.upstream_model_name ?? last.model ?? '',
                time: formatInstant(last.started_at),
              })}
        </StatusDot>
      ) : (
        <StatusDot tone="neutral" className="whitespace-normal">
          {t(keyId ? `${CLIENTS}.waitingKey` : `${CLIENTS}.waiting`, {
            client: CLIENT_LOG_NAMES[client],
          })}
        </StatusDot>
      )}
      {last && onViewLogs ? (
        <Button
          variant="link"
          size="sm"
          className="h-auto min-h-0 px-0 py-0"
          onClick={onViewLogs}
        >
          {t(`${CLIENTS}.viewLogs`)}
        </Button>
      ) : null}
    </div>
  )
}
