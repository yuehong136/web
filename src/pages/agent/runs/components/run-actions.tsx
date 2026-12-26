import { useTranslation } from 'react-i18next'
import { StatusDot } from '@/components/patterns/status-dot'
import { Button } from '@/components/ui/button'
import type { useRunActions } from '@/hooks/use-run-request'
import { ACTION_STATE } from '../run-copy'

/** What a run did elsewhere, with the reference that the other side gave. */
export function RunActions({
  query,
}: {
  query: ReturnType<typeof useRunActions>
}) {
  const { t } = useTranslation()
  const actions = query.data?.actions ?? []
  if (query.isError && !query.data)
    return (
      <p role="alert" className="text-sm text-fg-muted">
        {t('runs.actions.failed')}{' '}
        <Button
          variant="link"
          size="sm"
          className="h-auto p-0"
          onClick={() => void query.refetch()}
        >
          {t('common.retry')}
        </Button>
      </p>
    )
  if (!actions.length) return null
  return (
    <section aria-labelledby="run-actions-title">
      <h2
        id="run-actions-title"
        className="mb-space-sm text-sm font-medium text-fg"
      >
        {t('runs.actions.title')}
      </h2>
      <ul className="divide-y divide-line-subtle rounded-radius-lg border border-line-subtle">
        {actions.map((action) => {
          const state = ACTION_STATE[action.state]
          return (
            <li
              key={action.id}
              className="flex flex-wrap items-center justify-between gap-space-sm px-space-base py-space-sm"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm text-fg">
                  {action.operation}
                </span>
                {action.reference ||
                (action.sent && action.state !== 'open') ? (
                  <span className="block text-xs break-all text-fg-muted">
                    {action.reference
                      ? `${t('runs.actions.reference')} ${action.reference}`
                      : t('runs.actions.noReference')}
                  </span>
                ) : null}
              </span>
              <StatusDot tone={state.tone} label={t(state.key)} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}
