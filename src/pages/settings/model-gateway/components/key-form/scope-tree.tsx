import { useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { GatewayCatalog, GatewayCatalogModel } from '@/api/model-gateway'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { cn } from '@/lib/utils'
import {
  connectionCheck,
  groupCatalog,
  hasCapability,
  isCallable,
  modelChecked,
  shownCapabilities,
  toggleConnection,
  toggleModel,
  type CapabilityFilter,
  type ConnectionGroup,
  type KeyScope,
} from '../../catalog'
import { EXPAND_ALL_MAX_MODELS, useGroupExpansion } from '../../expansion'
import { PREFIX, capabilityLabel, modelStateLabel } from '../../utils'

interface ScopeTreeProps {
  catalog: GatewayCatalog
  scope: KeyScope
  disabled?: boolean
  onChange: (scope: KeyScope) => void
}

/**
 * Connections with a tri-state checkbox (checked: the whole connection,
 * including models opened later; mixed: some models) and their models.
 * In a long catalog only the connections with single models picked start
 * open; a search opens the ones it matches.
 */
export function ScopeTree({
  catalog,
  scope,
  disabled,
  onChange,
}: ScopeTreeProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [capability, setCapability] = useState<CapabilityFilter>('all')
  const [chosen, setChosen] = useState<Record<string, boolean>>({})
  const query = search.trim().toLowerCase()
  const expansion = useGroupExpansion({
    chosen,
    onChoose: (ids, open) =>
      setChosen((current) => ({
        ...current,
        ...Object.fromEntries(ids.map((id) => [id, open])),
      })),
    defaultOpen: (id) =>
      catalog.models.length <= EXPAND_ALL_MAX_MODELS ||
      catalog.models.some(
        (model) =>
          model.instance_id === id && scope.modelIds.includes(model.model_id),
      ),
    searchKey: query,
  })
  const groups = groupCatalog(
    catalog,
    (model) =>
      hasCapability(model, capability) &&
      (!query ||
        model.provider.toLowerCase().includes(query) ||
        model.instance_name.toLowerCase().includes(query) ||
        model.names.some((name) => name.toLowerCase().includes(query))),
  )

  return (
    <div className="overflow-hidden rounded-radius-lg border border-line-subtle">
      <div className="flex flex-wrap items-center gap-space-sm border-b border-line-subtle p-space-sm">
        <div className="min-w-48 flex-1">
          <Input
            type="search"
            inputSize="sm"
            aria-label={t(`${PREFIX}.keyForm.searchModels`)}
            placeholder={t(`${PREFIX}.keyForm.searchModels`)}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            leftIcon={<Search className="size-icon-sm" aria-hidden="true" />}
          />
        </div>
        <SegmentedControl
          size="sm"
          className="max-w-full overflow-x-auto"
          aria-label={t(`${PREFIX}.capabilityFilter.label`)}
          value={capability}
          onValueChange={setCapability}
          options={[
            {
              value: 'all',
              label: t(`${PREFIX}.capabilityFilter.allCapabilities`),
            },
            { value: 'chat', label: t(`${PREFIX}.capabilities.chat`) },
            {
              value: 'image2text',
              label: t(`${PREFIX}.capabilities.image2text`),
            },
            {
              value: 'embedding',
              label: t(`${PREFIX}.capabilities.embedding`),
            },
            {
              value: 'rerank',
              label: t(`${PREFIX}.capabilities.rerank`),
            },
            {
              value: 'image_generation',
              label: t(`${PREFIX}.capabilities.image_generation`),
            },
            {
              value: 'video_generation',
              label: t(`${PREFIX}.capabilities.video_generation`),
            },
            {
              value: 'speech2text',
              label: t(`${PREFIX}.capabilities.speech2text`),
            },
            { value: 'tts', label: t(`${PREFIX}.capabilities.tts`) },
          ]}
        />
      </div>
      <div className="max-h-96 overflow-y-auto">
        {groups.length === 0 ? (
          <p className="p-space-lg text-center text-sm text-fg-subtle">
            {t(`${PREFIX}.keyForm.noModels`)}
          </p>
        ) : (
          groups.flatMap((group) =>
            group.connections.map((connection) => (
              <ConnectionNode
                key={connection.instance_id}
                connection={connection}
                allModels={catalog.models.filter(
                  (model) => model.instance_id === connection.instance_id,
                )}
                scope={scope}
                disabled={disabled}
                expanded={expansion.isOpen(connection.instance_id)}
                onOpenChange={(open) =>
                  expansion.setOpen(connection.instance_id, open)
                }
                onChange={onChange}
              />
            )),
          )
        )}
      </div>
    </div>
  )
}

function ConnectionNode({
  connection,
  allModels,
  scope,
  disabled,
  expanded,
  onOpenChange,
  onChange,
}: {
  connection: ConnectionGroup
  allModels: GatewayCatalogModel[]
  scope: KeyScope
  disabled?: boolean
  expanded: boolean
  onOpenChange: (open: boolean) => void
  onChange: (scope: KeyScope) => void
}) {
  const { t } = useTranslation()
  const state = connectionCheck(scope, connection)
  const name = `${connection.provider} · ${connection.instance_name}`
  const open = allModels.filter(isCallable)
  const picked = open.filter((model) => scope.modelIds.includes(model.model_id))
  const notRelayed = allModels.every(
    (model) => model.reason === 'provider_not_supported',
  )
  // Toggling acts on every model of the connection, not just the shown ones.
  const whole = { ...connection, models: allModels }
  return (
    <div className="border-b border-line-subtle last:border-b-0">
      <div className="flex items-center gap-space-sm bg-sunken px-space-md py-space-sm">
        <Checkbox
          checked={state === 'checked'}
          indeterminate={state === 'mixed'}
          disabled={disabled || (notRelayed && state === 'unchecked')}
          aria-label={t(`${PREFIX}.keyForm.connectionLabel`, { name })}
          onCheckedChange={() => onChange(toggleConnection(scope, whole))}
        />
        <button
          type="button"
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-space-sm rounded-radius-sm text-left outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus"
          onClick={() => onOpenChange(!expanded)}
        >
          <ChevronRight
            className={cn(
              'size-icon-sm shrink-0 text-fg-muted transition-transform motion-reduce:transition-none',
              expanded && 'rotate-90',
            )}
            aria-hidden="true"
          />
          <ProviderLogo provider={connection.provider} size="sm" />
          <span className="min-w-0 truncate text-sm font-medium text-fg">
            {name}
          </span>
        </button>
        {state === 'checked' ? (
          <Badge identity={6}>{t(`${PREFIX}.keyForm.wholeConnection`)}</Badge>
        ) : null}
        <span className="ml-auto shrink-0 text-xs text-fg-subtle">
          {state === 'checked'
            ? t(`${PREFIX}.keyForm.countOpen`, { count: open.length })
            : t(`${PREFIX}.keyForm.countPicked`, {
                picked: picked.length,
                total: open.length,
              })}
        </span>
      </div>
      <ul hidden={!expanded}>
        {connection.models.map((model) => {
          const checked = modelChecked(scope, model)
          const reason = modelStateLabel(t, model)
          return (
            <li
              key={model.model_id}
              className={cn(
                'flex items-center gap-space-sm py-space-xs pr-space-md pl-space-2xl',
                !isCallable(model) && 'text-fg-subtle',
              )}
            >
              <Checkbox
                checked={checked}
                disabled={disabled || (!isCallable(model) && !checked)}
                aria-label={t(`${PREFIX}.keyForm.modelLabel`, {
                  name: model.call_name,
                })}
                onCheckedChange={() =>
                  onChange(toggleModel(scope, whole, model))
                }
              />
              <span className="min-w-0 flex-1 truncate font-mono text-sm">
                {model.call_name}
              </span>
              {reason ? <Badge variant="outline">{reason}</Badge> : null}
              {shownCapabilities(model)
                .slice(0, 2)
                .map((type) => (
                  <Badge key={type}>{capabilityLabel(t, type)}</Badge>
                ))}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
