import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, SlidersHorizontal } from 'lucide-react'
import {
  type ModelDefault,
  type ModelProvider,
  type TenantModel,
} from '@/api/llm-provider-types'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { modelDefaultFields } from '@/hooks/use-default-model-request'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useProviderInstances } from '@/hooks/use-model-provider-request'
import { cn } from '@/lib/utils'
import { StatusLight } from '@/pages/settings/model-gateway/components/models/model-status'
import { modelsTone, type GatewayIndex } from './provider-health'

/** What the detail pane shows: the default models or one provider. */
export type ModelsSelection =
  { kind: 'defaults' } | { kind: 'provider'; name: string }

const itemClass = (selected: boolean) =>
  cn(
    'flex w-full min-w-0 items-center gap-space-sm rounded-radius-lg px-space-sm py-space-sm text-left outline-hidden transition-colors duration-(--motion-fast) focus-visible:ring-2 focus-visible:ring-line-focus',
    selected ? 'bg-fill-selected' : 'hover:bg-fill-hover',
  )

function ListItem({
  selected,
  onSelect,
  leading,
  title,
  subtitle,
  trailing,
}: {
  selected: boolean
  onSelect: () => void
  leading: ReactNode
  title: string
  subtitle: ReactNode
  trailing?: ReactNode
}) {
  return (
    <li className="min-w-0">
      <button
        type="button"
        aria-current={selected ? 'true' : undefined}
        onClick={onSelect}
        className={itemClass(selected)}
      >
        {leading}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium text-fg">{title}</span>
          <span className="truncate text-xs text-fg-subtle tabular-nums">
            {subtitle}
          </span>
        </span>
        {trailing}
      </button>
    </li>
  )
}

function ProviderItem({
  name,
  models,
  index,
  selected,
  onSelect,
}: {
  name: string
  /** This provider's models; undefined while they load. */
  models: TenantModel[] | undefined
  index: GatewayIndex
  selected: boolean
  onSelect: () => void
}) {
  const { t } = useTranslation()
  const instances = useProviderInstances(name)
  // A provider row without connections is a leftover; hide it once the
  // instances query has confirmed there are none.
  if (instances.isSuccess && instances.data.length === 0) return null
  const tone = models ? modelsTone(t, models, index) : 'neutral'
  const facts = [
    instances.isSuccess
      ? t('settings.models.connections', { count: instances.data.length })
      : null,
    models ? t('settings.models.modelCount', { count: models.length }) : null,
  ].filter(Boolean)
  return (
    <ListItem
      selected={selected}
      onSelect={onSelect}
      leading={<ProviderLogo provider={name} size="md" />}
      title={name}
      subtitle={facts.join(' · ')}
      trailing={
        tone === 'neutral' ? null : (
          <span className="inline-flex shrink-0 items-center">
            <StatusLight tone={tone} />
            <span className="sr-only">
              {t(`settings.models.health.summary.${tone}`)}
            </span>
          </span>
        )
      }
    />
  )
}

/**
 * The left column of the models workspace: the default models first, then
 * every connected provider with its worst health. Providers that are not
 * connected live in the catalog dialog, not here.
 */
export function ProviderList({
  providers,
  models,
  defaults,
  index,
  selection,
  onSelect,
  onConnect,
  className,
}: {
  providers: ModelProvider[]
  /** Every configured model; undefined while the inventory loads. */
  models: TenantModel[] | undefined
  defaults: ModelDefault[] | undefined
  index: GatewayIndex
  selection: ModelsSelection
  onSelect: (selection: ModelsSelection) => void
  /** Opens the provider catalog. */
  onConnect: () => void
  className?: string
}) {
  const { t } = useTranslation()
  const slots = new Set<string>(Object.values(modelDefaultFields))
  const total = slots.size
  const set = (defaults ?? []).filter(
    (row) =>
      slots.has(row.model_type) &&
      row.enable &&
      (row.model_id || row.model_name),
  ).length
  return (
    <nav
      aria-label={t('settings.models.workspace.listLabel')}
      data-slot="provider-list"
      className={cn('flex min-w-0 flex-col gap-space-xs', className)}
    >
      <ul className="flex flex-col gap-space-2xs">
        <ListItem
          selected={selection.kind === 'defaults'}
          onSelect={() => onSelect({ kind: 'defaults' })}
          leading={
            <span
              aria-hidden
              className="flex size-7 shrink-0 items-center justify-center rounded-radius-md bg-accent-soft text-accent-fg"
            >
              <SlidersHorizontal className="size-icon-sm" />
            </span>
          }
          title={t('settings.models.defaults')}
          subtitle={
            defaults
              ? t('settings.models.defaultsProgress', { set, total })
              : null
          }
          trailing={
            defaults && set < total ? (
              <Badge tone="warning" variant="soft" className="shrink-0">
                {t('settings.models.workspace.unset', { count: total - set })}
              </Badge>
            ) : null
          }
        />
      </ul>
      <div className="mt-space-sm flex items-center gap-space-sm px-space-sm">
        <h2 className="min-w-0 flex-1 truncate text-xs font-medium text-fg-subtle">
          {t('settings.models.connected')}
        </h2>
        <span className="text-xs text-fg-subtle tabular-nums">
          {providers.length}
        </span>
      </div>
      {providers.length ? (
        <ul className="flex flex-col gap-space-2xs">
          {providers.map((provider) => (
            <ProviderItem
              key={provider.name}
              name={provider.name}
              models={models?.filter(
                (model) => model.provider_name === provider.name,
              )}
              index={index}
              selected={
                selection.kind === 'provider' &&
                selection.name === provider.name
              }
              onSelect={() =>
                onSelect({ kind: 'provider', name: provider.name })
              }
            />
          ))}
        </ul>
      ) : (
        <p className="px-space-sm text-xs text-fg-subtle">
          {t('settings.models.workspace.noneConnected')}
        </p>
      )}
      <Button
        variant="outline"
        size="sm"
        className="mt-space-sm justify-start"
        leftIcon={<Plus aria-hidden className="size-icon-sm" />}
        onClick={onConnect}
      >
        {t('settings.models.connectProvider')}
      </Button>
    </nav>
  )
}
