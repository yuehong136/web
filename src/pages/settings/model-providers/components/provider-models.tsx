import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'
import { modelProvidersAPI } from '@/api/llm-providers'
import type { ModelDefault, TenantModel } from '@/api/llm-provider-types'
import {
  ModelCapabilities,
  ModelCapability,
} from '@/components/models/model-capabilities'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tooltip } from '@/components/ui/tooltip'
import { useModelProviderMutation } from '@/hooks/use-model-provider-mutation'
import { getCurrentLanguage } from '@/locales/i18n'
import { cn } from '@/lib/utils'
import { StatusLight } from '@/pages/settings/model-gateway/components/models/model-status'
import {
  makesImages,
  mediaPriceHint,
  priceSummary,
} from '@/pages/settings/model-gateway/pricing'
import { formatCount } from '@/pages/settings/model-gateway/utils'
import { sortProviderTags } from './available-model-filters'
import { ModelMutationError } from './model-mutation-error'
import { ModelBatchVerification } from './model-batch-verification'
import { useModelVerification } from './use-model-verification'
import { ModelProbeStatus, ModelRowActions } from './model-row-actions'
import {
  contextLabel,
  providerModelStatus,
  type GatewayIndex,
  type ProviderModelStatus,
} from './provider-health'

type Pending =
  | { kind: 'remove'; model: TenantModel }
  | { kind: 'turnOff'; model: TenantModel; uses: string[] }

function HealthPill({ status }: { status: ProviderModelStatus }) {
  const pill = (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-space-xs text-xs whitespace-nowrap tabular-nums',
        status.tone === 'success' && 'text-success-fg',
        status.tone === 'warning' && 'font-medium text-warning-fg',
        status.tone === 'danger' && 'font-medium text-danger-fg',
        status.tone === 'neutral' && 'text-fg-subtle',
      )}
    >
      <StatusLight tone={status.tone} />
      <span className="truncate">{status.label}</span>
    </span>
  )
  if (!status.detail) return pill
  return (
    <Tooltip
      content={status.detail}
      side="top"
      align="start"
      className="max-w-80"
    >
      <button
        type="button"
        className="max-w-full cursor-default rounded-radius-full outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus"
        aria-label={`${status.label}: ${status.detail}`}
      >
        {pill}
      </button>
    </Tooltip>
  )
}

/**
 * Every model of one provider in a table: what it can do, how much context
 * and money it takes, whether its upstream answers, and its switch. Health,
 * price and call counts come from the model gateway's catalog; without it
 * those cells stay empty.
 */
export function ProviderModels({
  provider,
  models,
  defaults,
  index,
}: {
  provider: string
  models: TenantModel[]
  defaults: ModelDefault[]
  index: GatewayIndex
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [capability, setCapability] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<Pending | null>(null)
  const [failure, setFailure] = useState<unknown>(null)
  const mutation = useModelProviderMutation()
  const perform = (operation: () => Promise<unknown>, done?: () => void) => {
    setFailure(null)
    mutation.mutate(operation, {
      onSuccess: done,
      onError: (error) => setFailure(error),
    })
  }
  const capabilities = useMemo(
    () =>
      sortProviderTags(models.flatMap((model) => model.model_types).join(',')),
    [models],
  )
  const active =
    capability && capabilities.includes(capability) ? capability : null
  const term = search.trim().toLowerCase()
  const shown = models.filter(
    (model) =>
      (!active || model.model_types.some((type) => type === active)) &&
      (!term ||
        model.name.toLowerCase().includes(term) ||
        model.instance_name.toLowerCase().includes(term)),
  )
  const verification = useModelVerification(shown)
  const [checking, setChecking] = useState(false)
  const usesOf = (model: TenantModel) =>
    defaults
      .filter((row) => row.enable && row.model_id === model.id)
      .map((row) => t(`common.modelPicker.capabilities.${row.model_type}`))
  const list = (items: string[]) =>
    new Intl.ListFormat(getCurrentLanguage(), { type: 'conjunction' }).format(
      items,
    )
  const setStatus = (model: TenantModel, next: boolean) =>
    perform(
      () =>
        modelProvidersAPI.setModelStatus(
          provider,
          model.instance_id,
          model.name,
          model.id,
          next,
        ),
      () => setPendingAction(null),
    )
  const chip = (pressed: boolean) =>
    cn(
      'inline-flex min-h-[var(--control-height-sm)] items-center gap-space-xs rounded-radius-md border px-space-sm text-xs outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-line-focus',
      pressed
        ? 'border-line-strong bg-fill-selected font-medium text-fg'
        : 'border-line text-fg-muted hover:bg-fill-hover',
    )
  return (
    <section
      aria-label={t('settings.models.workspace.models')}
      data-slot="provider-models"
      className="flex min-w-0 flex-col gap-space-sm"
    >
      <div className="flex flex-wrap items-center gap-space-sm">
        <h3 className="min-w-0 flex-1 text-sm font-semibold text-fg">
          {t('settings.models.workspace.models')}
        </h3>
        <fieldset
          aria-label={t('settings.models.filterCapabilities')}
          className="order-last flex w-full min-w-0 flex-wrap gap-space-xs"
        >
          <button
            type="button"
            aria-pressed={active === null}
            onClick={() => setCapability(null)}
            className={chip(active === null)}
          >
            {t('settings.models.allProviders')}
            <span className="text-fg-subtle tabular-nums">{models.length}</span>
          </button>
          {capabilities.length > 1
            ? capabilities.map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={active === type}
                  onClick={() => setCapability(active === type ? null : type)}
                  className={chip(active === type)}
                >
                  <ModelCapability type={type} />
                  <span className="text-fg-subtle tabular-nums">
                    {
                      models.filter((model) =>
                        model.model_types.some((item) => item === type),
                      ).length
                    }
                  </span>
                </button>
              ))
            : null}
        </fieldset>
        {models.length > 1 && (
          <ModelBatchVerification
            verification={verification}
            disabled={mutation.isPending || checking}
          />
        )}
        <Input
          type="search"
          inputSize="sm"
          className="w-40 sm:w-52"
          aria-label={t('settings.models.workspace.filterModels')}
          placeholder={t('settings.models.workspace.filterModels')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          leftIcon={<Search aria-hidden className="size-icon-sm" />}
        />
      </div>
      {shown.length === 0 ? (
        <p className="rounded-radius-xl border border-dashed border-line px-space-md py-space-lg text-center text-sm text-fg-muted">
          {models.length
            ? t('common.noResults')
            : t('settings.models.workspace.noModels')}
        </p>
      ) : (
        <Table wrapperClassName="rounded-radius-xl border border-line-subtle bg-raised">
          <TableHeader>
            <TableRow>
              <TableHead>
                {t('settings.models.workspace.columns.model')}
              </TableHead>
              <TableHead>
                {t('settings.models.workspace.columns.capabilities')}
              </TableHead>
              <TableHead className="text-right whitespace-nowrap">
                {t('settings.models.workspace.columns.context')}
              </TableHead>
              <TableHead className="text-right whitespace-nowrap">
                {t('settings.models.workspace.columns.price')}
              </TableHead>
              <TableHead>
                {t('settings.models.workspace.columns.health')}
              </TableHead>
              <TableHead>
                <span className="sr-only">
                  {t('settings.models.workspace.columns.actions')}
                </span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((model) => {
              const entry = index.get(model.id)
              const uses = usesOf(model)
              const on = model.status === 'active'
              const needsType = !model.model_types.length
              const facts = [
                model.instance_name === 'default'
                  ? t('common.modelPicker.defaultConnection')
                  : model.instance_name,
                entry
                  ? t('settings.models.workspace.calls7d', {
                      count: entry.requests_7d,
                      formatted: formatCount(entry.requests_7d),
                    })
                  : null,
              ].filter(Boolean)
              return (
                <TableRow key={model.id} data-off={on ? undefined : ''}>
                  <TableCell className="w-full max-w-0 min-w-40">
                    <span className="flex min-w-0 items-center gap-space-xs">
                      <span
                        className={cn(
                          'truncate font-mono text-sm font-medium',
                          on ? 'text-fg' : 'text-fg-subtle',
                        )}
                        title={model.name}
                      >
                        {model.name}
                      </span>
                      {needsType ? (
                        <Badge
                          tone="warning"
                          variant="soft"
                          className="shrink-0"
                        >
                          {t('settings.models.instances.needsType')}
                        </Badge>
                      ) : (
                        <ModelProbeStatus
                          status={
                            verification.statuses[model.id] ??
                            model.extra?.verify
                          }
                        />
                      )}
                    </span>
                    <span className="flex min-w-0 items-center gap-space-xs">
                      {uses.length ? (
                        <Badge
                          tone="accent"
                          variant="soft"
                          className="shrink-0"
                        >
                          {t('settings.models.defaultFor', {
                            list: list(uses),
                          })}
                        </Badge>
                      ) : null}
                      <span className="truncate text-xs text-fg-subtle tabular-nums">
                        {facts.join(' · ')}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell>
                    {needsType ? (
                      <span className="text-xs text-fg-muted">
                        {t('settings.models.instances.setTypeHint')}
                      </span>
                    ) : (
                      <ModelCapabilities
                        types={model.model_types}
                        visibleTypes={3}
                        tools={model.is_tools}
                      />
                    )}
                  </TableCell>
                  <TableCell className="text-right text-xs whitespace-nowrap text-fg-muted tabular-nums">
                    {contextLabel(model, entry) ?? '—'}
                  </TableCell>
                  <TableCell
                    className="text-right text-xs whitespace-nowrap text-fg-muted tabular-nums"
                    title={
                      entry?.pricing
                        ? (mediaPriceHint(
                            t,
                            entry.pricing,
                            model.model_types,
                          ) ?? undefined)
                        : undefined
                    }
                  >
                    {priceSummary(
                      t,
                      entry?.pricing,
                      makesImages(model.model_types),
                    ) ?? '—'}
                  </TableCell>
                  <TableCell>
                    <HealthPill status={providerModelStatus(t, model, entry)} />
                  </TableCell>
                  <TableCell>
                    <ModelRowActions
                      model={model}
                      pending={
                        mutation.isPending || verification.busy || checking
                      }
                      onChecking={(next) => {
                        if (next) verification.clear()
                        setChecking(next)
                      }}
                      onToggle={(next) => {
                        // Turning off a default model breaks that use, so
                        // say which one before doing it.
                        if (!next && uses.length)
                          setPendingAction({ kind: 'turnOff', model, uses })
                        else setStatus(model, next)
                      }}
                      onRemove={() => {
                        setFailure(null)
                        setPendingAction({ kind: 'remove', model })
                      }}
                    />
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
      {index.size ? (
        <p className="text-xs text-fg-subtle">
          {t('settings.models.workspace.gatewayNote')}
        </p>
      ) : null}
      {!pendingAction && failure !== null ? (
        <ModelMutationError error={failure} />
      ) : null}
      <ConfirmDialog
        variant="destructive"
        open={!!pendingAction}
        onOpenChange={(open) =>
          !open && !mutation.isPending && setPendingAction(null)
        }
        title={
          pendingAction?.kind === 'turnOff'
            ? t('settings.models.workspace.turnOffTitle', {
                name: pendingAction.model.name,
              })
            : t('common.delete')
        }
        description={
          <div className="space-y-space-sm">
            <span className="block">
              {pendingAction?.kind === 'turnOff'
                ? t('settings.models.workspace.turnOffConfirm', {
                    list: list(pendingAction.uses),
                  })
                : t('settings.models.instances.deleteConfirm', {
                    name: pendingAction?.model.name,
                  })}
            </span>
            {failure !== null ? <ModelMutationError error={failure} /> : null}
          </div>
        }
        cancelLabel={t('common.cancel')}
        confirmLabel={
          pendingAction?.kind === 'turnOff'
            ? t('settings.models.workspace.turnOff')
            : t('common.delete')
        }
        pending={mutation.isPending}
        onConfirm={() => {
          if (!pendingAction) return
          const { model } = pendingAction
          if (pendingAction.kind === 'turnOff') setStatus(model, false)
          else
            perform(
              () =>
                modelProvidersAPI.deleteModel(
                  provider,
                  model.instance_id,
                  model.name,
                ),
              () => setPendingAction(null),
            )
        }}
      />
    </section>
  )
}
