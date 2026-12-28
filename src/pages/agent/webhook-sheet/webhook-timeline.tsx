import { isQueritSearch } from '../features/runtime-workbench/runtime-tool-calls'
import { maskSensitivePayload } from '../adapters/trace-utils'
import { useTranslation } from 'react-i18next'
import { Badge, badgeLook } from '@/components/ui/badge'
import { JsonViewer } from '../form/components/json-viewer'
import { formatTimestampDetailed } from '@/lib/utils'
import type { AgentWebhookTraceEvent } from '@/types/agent'

interface WebhookTimelineProps {
  events: AgentWebhookTraceEvent[]
}

function isQueritEvent({ event, data }: AgentWebhookTraceEvent) {
  return (
    isQueritSearch(data?.component_name, data?.component_type) ||
    ((event === 'tool_call' || event === 'tool_result') &&
      isQueritSearch(data?.tool ?? data?.tool_name, data?.tool_type))
  )
}

const getEventTitle = (event: AgentWebhookTraceEvent) => {
  const data = event.data
  if (data?.component_name) {
    return `${event.event || 'event'} · ${String(data.component_name)}`
  }
  if (data?.component_id) {
    return `${event.event || 'event'} · ${String(data.component_id)}`
  }
  return event.event || 'event'
}

export function WebhookTimeline({ events }: WebhookTimelineProps) {
  const { t } = useTranslation()

  if (!events.length) {
    return (
      <div className="rounded-radius-lg border border-line-subtle bg-sunken p-space-lg text-center text-sm text-fg-muted">
        {t('agent.delivery.webhook.timeline.empty')}
      </div>
    )
  }

  return (
    <div className="space-y-space-base">
      {events.map((event, index) => {
        const querit = isQueritEvent(event)
        const failed = event.event === 'error' || Boolean(event.data?.error)
        const timestamp =
          typeof event.timestamp === 'number'
            ? event.timestamp
            : typeof event.time === 'number'
              ? event.time
              : undefined

        return (
          <div
            key={`${event.event}-${event.message_id || index}-${index}`}
            className="rounded-radius-lg border border-line bg-sunken p-space-base"
          >
            <div className="mb-space-sm flex flex-wrap items-center justify-between gap-space-sm">
              <div>
                <p className="text-sm font-medium text-fg">
                  {querit
                    ? `${event.event || 'event'} · ${t('flow.queritSearch')}`
                    : getEventTitle(event)}
                </p>
                {timestamp ? (
                  <p className="mt-space-xs text-xs text-fg-subtle">
                    {formatTimestampDetailed(timestamp)}
                  </p>
                ) : null}
              </div>
              <Badge {...badgeLook(failed ? 'destructive' : 'secondary')}>
                {failed ? 'error' : event.event || 'event'}
              </Badge>
            </div>
            <JsonViewer
              data={
                querit
                  ? maskSensitivePayload(event.data || event)
                  : event.data || event
              }
            />
          </div>
        )
      })}
    </div>
  )
}
