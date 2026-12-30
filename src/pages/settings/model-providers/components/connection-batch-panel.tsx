import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useProviderInstances } from '@/hooks/use-model-provider-request'
import { instanceName, type PendingConnection } from './connection-batch'
import type { ConnectionBatch } from './use-connection-batch'

export function ConnectionBatchPanel({
  batch,
  connected,
  open,
  editing,
}: {
  batch: ConnectionBatch
  connected: boolean
  open: (entry?: PendingConnection) => void
  editing: boolean
}) {
  const { t } = useTranslation()
  const { provider, entries, saving, failure } = batch
  const inventory = useProviderInstances(connected ? provider : '')
  const before = useRef('')
  const blocked = connected && (inventory.isError || inventory.isPending)
  return (
    <section
      data-slot="connection-batch"
      aria-busy={saving}
      className="mb-space-lg min-w-0 rounded-radius-lg border border-line-subtle bg-raised p-space-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <h2 className="text-sm font-semibold text-fg">
          {t('settings.models.batch.title', {
            provider,
            count: entries.length,
          })}
        </h2>
        <div className="flex flex-wrap gap-space-xs">
          <Button
            size="sm"
            variant="ghost"
            disabled={saving || editing}
            onClick={() => batch.remove()}
          >
            {t('settings.models.batch.discard')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={saving || editing}
            onClick={() => open()}
            leftIcon={<Plus aria-hidden className="size-icon-sm" />}
          >
            {t('settings.models.workspace.addConnection')}
          </Button>
          <Button
            size="sm"
            loading={saving}
            disabled={!entries.length || blocked || saving || editing}
            onClick={() => void batch.save(inventory.data ?? [])}
          >
            {t('common.save')}
          </Button>
        </div>
      </div>
      <p className="mt-space-xs text-sm text-fg-muted">
        {t(
          editing
            ? 'settings.models.batch.finish'
            : 'settings.models.batch.hint',
        )}
      </p>
      {connected && inventory.isError && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => void inventory.refetch()}
        >
          {t('common.retry')}
        </Button>
      )}
      <ul className="mt-space-sm divide-y divide-line-subtle">
        {entries.map((entry, index) => {
          const error = failure?.id === entry.id ? failure.reason : undefined
          const id = 'pending-' + entry.id
          return (
            <li
              key={entry.id}
              className="flex min-w-0 flex-wrap items-center gap-space-sm py-space-sm"
            >
              <Label htmlFor={id} className="max-w-full truncate">
                {entry.kind === 'update'
                  ? entry.original.instance_name
                  : t('settings.models.batch.new', { index: index + 1 })}
                <span aria-hidden className="ml-space-xs text-danger-fg">
                  *
                </span>
              </Label>
              <Input
                id={id}
                className="min-w-0 flex-1 basis-48 bg-sunken"
                required
                value={instanceName(entry)}
                autoComplete="new-password"
                disabled={saving || editing}
                aria-invalid={!!error}
                aria-describedby={error ? id + '-error' : undefined}
                placeholder={t('settings.models.instances.name')}
                onFocus={(e) => {
                  before.current = e.target.value
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return
                  if (e.key === 'Escape') batch.rename(entry, before.current)
                  if (e.key === 'Escape' || e.key === 'Enter') {
                    e.preventDefault()
                    e.currentTarget.blur()
                  }
                }}
                onChange={(e) => batch.rename(entry, e.target.value)}
              />
              {entry.kind === 'create' && entry.input.custom_models && (
                <span className="text-xs text-fg-muted">
                  {t('settings.models.modelCount', {
                    count: entry.input.custom_models.length,
                  })}
                </span>
              )}
              <div className="flex items-center gap-space-xs">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={saving || editing}
                  onClick={() => open(entry)}
                >
                  {t('common.edit')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={saving || editing}
                  onClick={() => batch.remove(entry.id)}
                >
                  {t('settings.models.batch.remove')}
                </Button>
              </div>
              {error && (
                <p
                  role="alert"
                  id={id + '-error'}
                  className="flex w-full items-center gap-space-xs text-sm text-danger-fg"
                >
                  <AlertCircle aria-hidden className="size-icon-sm" />
                  {error === 'invalidName' || error === 'nameTaken'
                    ? t('settings.models.instances.' + error)
                    : t('settings.models.batch.' + error)}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
