import { isQueritSearch } from '../features/runtime-workbench/runtime-tool-calls'
import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { APIError } from '@/api/client-types'
import { agentAPI } from '@/api/agent'
import { Button } from '@/components/ui/button'
import { agentQueryKeys } from '@/hooks/agent-query-keys'

type TraceProps = { agent: string; message: string; token: string }

function toolNames(payload: unknown): Array<{ name: string; querit: boolean }> {
  if (!Array.isArray(payload)) {
    if (
      payload &&
      typeof payload === 'object' &&
      Object.keys(payload).length === 0
    )
      return []
    throw new APIError(502, 'INVALID_TRACE', 'Invalid trace')
  }
  return payload.flatMap((item) => {
    if (!Array.isArray(item?.trace)) return []
    return item.trace.flatMap((step: unknown) => {
      if (
        !step ||
        typeof step !== 'object' ||
        !('tool_name' in step) ||
        typeof step.tool_name !== 'string' ||
        !step.tool_name.trim()
      )
        return []
      return [
        {
          name: step.tool_name,
          querit: isQueritSearch(
            step.tool_name,
            'tool_type' in step ? step.tool_type : undefined,
          ),
        },
      ]
    })
  })
}

export function SharedToolTrace({ agent, message, token }: TraceProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  // The share page remounts on credential changes. Keep the token out of the
  // query key and do not reuse private trace data or retry an invalid token.
  const visit = useId()
  const query = useQuery({
    queryKey: agentQueryKeys.sharedTrace(agent, message, visit),
    queryFn: async ({ signal }) =>
      toolNames(await agentAPI.fetchSharedTrace(agent, message, token, signal)),
    enabled: open && !!token,
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
  const forbidden =
    query.error instanceof APIError && [401, 403].includes(query.error.status)
  return (
    <details
      className="text-sm text-fg-muted"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="w-fit cursor-pointer rounded-radius-sm focus-visible:ring-2 focus-visible:ring-line-focus">
        {t('agent.sharedTools.label')}
      </summary>
      {open &&
        (query.isFetching ? (
          <output>{t('common.loading')}</output>
        ) : query.isError ? (
          <div role="alert">
            {t(
              forbidden
                ? 'agent.sharedTools.denied'
                : 'agent.sharedTools.failed',
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void query.refetch()}
            >
              {t('common.retry')}
            </Button>
          </div>
        ) : query.data?.length ? (
          <ol className="list-inside list-decimal break-words">
            {query.data.map((tool, i) => (
              <li key={i}>
                {tool.querit ? t('flow.queritSearch') : tool.name}
              </li>
            ))}
          </ol>
        ) : (
          <span>{t('agent.sharedTools.empty')}</span>
        ))}
    </details>
  )
}
