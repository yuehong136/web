import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { APIError } from '@/api/client'
import type { AcceptedSkillOperation } from '@/api/skill-types'
import { skillsAPI } from '@/api/skills'
import {
  useSkillAction,
  useSkillOperation,
  useSkillUpdates,
  useSkillCapabilities,
} from '@/hooks/use-skill-request'
import { PageErrorState } from '@/components/patterns'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'

/** What to say about a failed request. */
export function useSkillErrorText(error: unknown) {
  const { t, i18n } = useTranslation()
  if (!error) return
  const code =
    error instanceof APIError
      ? error.code
      : typeof error === 'string'
        ? error
        : ''
  const key = `skills.errors.${code}`
  const statusKey = `skills.errors.HTTP_${error instanceof APIError ? error.status : 0}`
  return i18n.exists(key)
    ? t(key)
    : i18n.exists(statusKey)
      ? t(statusKey)
      : t('skills.error')
}

export function SkillError({ error }: { error: unknown }) {
  const text = useSkillErrorText(error)
  return text ? (
    <p role="alert" className="text-sm text-danger-fg">
      {text}
    </p>
  ) : null
}

/** In place of what could not be loaded. */
export function SkillErrorState({
  title,
  error,
  onRetry,
}: {
  title: string
  error: unknown
  onRetry?: () => void
}) {
  return (
    <PageErrorState
      role="alert"
      title={title}
      description={useSkillErrorText(error)}
      onRetry={onRetry}
    />
  )
}

/** Destructive confirmation shared by both skill protocols. */
export function SkillDeleteDialog({
  open,
  title,
  onClose,
  onConfirm,
  pending,
  returnFocus,
}: {
  open: boolean
  title?: string
  onClose: () => void
  onConfirm: () => void
  pending: boolean
  returnFocus?: HTMLElement | null
}) {
  const { t } = useTranslation()
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(value) => {
        if (!value && !pending) onClose()
      }}
      variant="destructive"
      pending={pending}
      returnFocus={returnFocus}
      title={title ?? t('skills.deleteConfirm')}
      description={t('skills.deleteDescription')}
      cancelLabel={t('skills.cancel')}
      confirmLabel={t('skills.delete')}
      onConfirm={onConfirm}
    />
  )
}

/** URL is the durable locator; task progress itself always comes from the server. */
export function useSkillOperationRoute() {
  const [params, setParams] = useSearchParams()
  const notify = useSkillUpdates()
  const ids = params
    .getAll('operation')
    .filter((id) => /^[a-f0-9]{32}$/.test(id))
  const accepted = (operation: AcceptedSkillOperation) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (!next.getAll('operation').includes(operation.operation_id))
          next.append('operation', operation.operation_id)
        return next
      },
      { replace: true },
    )
  const dismiss = (id: string) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        next.delete('operation', id)
        return next
      },
      { replace: true },
    )
  const href = (path: string, extra?: Record<string, string>) => {
    const query = new URLSearchParams(extra)
    for (const id of ids) query.append('operation', id)
    return `${path}${query.size ? `?${query}` : ''}`
  }
  return { ids, accepted, dismiss, href, notify }
}

function SkillOperationCard({
  id,
  onDismiss,
  onAccepted,
  notify,
}: {
  notify: () => void
  id: string
  onDismiss: () => void
  onAccepted: (operation: AcceptedSkillOperation) => void
}) {
  const { t } = useTranslation()
  const query = useSkillOperation(id, notify)
  const action = useSkillAction(onAccepted)
  const capabilities = useSkillCapabilities()
  const operation = query.error ? undefined : query.data
  const installed = operation?.installation
  const completed = operation?.state === 'succeeded'
  const link =
    completed &&
    operation.kind === 'install' &&
    installed &&
    installed.version_id === operation.resource_id &&
    installed.version_id === operation.result.version_id &&
    installed.skill_id === operation.result.skill_id
      ? `/skills/${installed.space_id}/skills/${installed.skill_id}?version=${installed.version_id}`
      : undefined
  return (
    <section
      className="rounded-radius-lg border border-line bg-sunken p-space-base"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <div className="w-full min-w-0 text-sm wrap-anywhere sm:w-auto sm:flex-1">
          <strong>
            {link && installed ? (
              <>
                {t('skills.states.installed')} · {installed.name}{' '}
                {installed.version}
              </>
            ) : operation ? (
              t(`skills.operations.${operation.kind}`)
            ) : (
              t('skills.operation')
            )}
          </strong>
          {link && installed && (
            <p className="mt-space-xs text-xs text-fg-muted">
              {t(installed.active ? 'skills.active' : 'skills.inactiveVersion')}
              {' · '}
              {t(`skills.states.${installed.index_state}`)}
            </p>
          )}
        </div>
        {link && (
          <Button variant="outline" size="sm" asChild>
            <Link to={link}>{t('skills.openVersion')}</Link>
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={onDismiss}>
          {t('skills.dismiss')}
        </Button>
      </div>
      <SkillError error={query.error || action.error} />
      {operation ? (
        <>
          {!link && (
            <p>
              {t(`skills.states.${operation.state}`)}
              {operation.phase !== 'done' && (
                <> · {t(`skills.phases.${operation.phase}`)}</>
              )}
            </p>
          )}
          {!link &&
            operation.kind === 'install' &&
            (['sealed', 'indexing'].includes(operation.phase) ||
              (operation.phase === 'done' &&
                operation.state === 'succeeded')) && (
              <p className="text-sm text-fg-muted">{t('skills.filesStored')}</p>
            )}
          {!completed && (
            <p className="text-sm text-fg-muted">
              {t('skills.progress', operation.progress)}
            </p>
          )}
          {operation.error && <SkillError error={operation.error.error_code} />}
          {!link && operation.result.index_state && (
            <p>{t(`skills.states.${operation.result.index_state}`)}</p>
          )}
          {!!operation.result.skipped_binary_count && (
            <p>
              {t('skills.skipped', {
                count: operation.result.skipped_binary_count,
              })}
            </p>
          )}
          {operation.result.items
            .filter((item) => item.state !== 'succeeded')
            .map((item) => (
              <div key={item.id} className="py-space-xs text-sm">
                <span className="font-mono">{item.id}</span> ·{' '}
                {t(`skills.states.${item.state}`)}
                <SkillError error={item.error_code} />
              </div>
            ))}
          {['failed', 'partial'].includes(operation.state) &&
            (operation.error?.retryable ||
              operation.result.items.some((item) => item.retryable)) && (
              <Button
                disabled={action.isPending || !capabilities.data?.writable}
                onClick={() => {
                  const key = action.requestKey(`retry/${id}`)
                  action.mutate(() => skillsAPI.retry(id, key))
                }}
              >
                {t('skills.retry')}
              </Button>
            )}
        </>
      ) : (
        !query.error && <p>{t('skills.loading')}</p>
      )}
      <details className="pt-space-xs text-xs text-fg-subtle">
        <summary className="cursor-pointer">{t('skills.taskDetails')}</summary>
        <span className="font-mono break-all">{id}</span>
      </details>
      {query.error && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          {t('skills.refresh')}
        </Button>
      )}
    </section>
  )
}

export function SkillOperations({
  tracker,
}: {
  tracker: ReturnType<typeof useSkillOperationRoute>
}) {
  return (
    <div className="flex flex-col gap-space-sm">
      {tracker.ids.map((id) => (
        <SkillOperationCard
          key={id}
          id={id}
          onDismiss={() => tracker.dismiss(id)}
          onAccepted={tracker.accepted}
          notify={tracker.notify}
        />
      ))}
    </div>
  )
}

export function saveSkillBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = Array.from(name, (char) =>
    char === '/' || char === '\\' || char.charCodeAt(0) < 32 ? '_' : char,
  ).join('')
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
