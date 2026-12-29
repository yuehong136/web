import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, CloudDownload, RefreshCw } from 'lucide-react'
import { APIError } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'
import {
  modelTypeSchema,
  type ModelInstance,
  type ModelType,
  type InstanceCatalog,
  type TenantModel,
} from '@/api/llm-provider-types'
import { ModelCapability } from '@/components/models/model-capabilities'
import { CatalogItem } from './connection-catalog-item'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogBody,
  DialogHeader,
  DialogContent,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useModelProviderMutation } from '@/hooks/use-model-provider-mutation'
import {
  useInstanceCatalog,
  useTenantModels,
} from '@/hooks/use-model-provider-request'
import { getCurrentLanguage } from '@/locales/i18n'
import {
  compareConnectionModels,
  useCatalogDrafts,
  type ModelRow,
} from './connection-catalog'
import { EditCandidate } from './discovered-model-picker'
import { discoveredModelRegistration } from './instance-payload'
import { ModelMutationError } from './model-mutation-error'

type Props = {
  instance: ModelInstance
  gatewayDefault?: boolean
  disabled?: boolean
}
type Action = { kind: 'add' | 'remove'; names: string[] }
type Feedback = { added: number; skipped: number } | 'removed'
type Group = keyof ReturnType<typeof compareConnectionModels>
const groups: Group[] = ['available', 'registered', 'changed', 'outside']

export function ConnectionModels(props: Props) {
  const { id, provider_name, base_url, region } = props.instance
  return (
    <ConnectionInventory
      key={JSON.stringify([id, provider_name, base_url, region])}
      {...props}
    />
  )
}

function ConnectionInventory({ instance, gatewayDefault, disabled }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const drafts = useCatalogDrafts()
  const [live, setLive] = useState(false)
  const mutation = useModelProviderMutation<Feedback>()
  const presets = useInstanceCatalog(instance)
  const remote = useInstanceCatalog(instance, true)
  const registered = useTenantModels()
  const catalog = live ? remote : presets
  const busy = catalog.isFetching || registered.isFetching || mutation.isPending
  const failed = catalog.isError || registered.isError
  const owned = useMemo(
    () => registered.data?.filter((row) => row.instance_id === instance.id),
    [registered.data, instance.id],
  )
  const count = useMemo(() => {
    if (!presets.data || !owned || presets.isError || registered.isError)
      return 0
    const taken = new Set(owned.map((row) => row.name))
    return presets.data.items.filter((row) => !taken.has(row.model_name)).length
  }, [presets.data, owned, presets.isError, registered.isError])

  const refresh = (fromProvider: boolean) => {
    if (fromProvider !== live) drafts.reset()
    setLive(fromProvider)
    mutation.reset()
    void registered.refetch()
    void presets.refetch()
    if (fromProvider) void remote.refetch()
  }
  const supportsRemote = presets.data?.supports_remote === true
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (mutation.isPending) return
        if (!next) {
          drafts.reset()
          setLive(false)
          mutation.reset()
        }
        setOpen(next)
      }}
    >
      <DialogTrigger asChild onClick={() => refresh(supportsRemote)}>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || presets.isFetching || remote.isFetching}
          leftIcon={<RefreshCw aria-hidden className="size-icon-xs" />}
          title={
            supportsRemote
              ? t('settings.models.sync.remoteHint')
              : t('settings.models.sync.staticHint')
          }
        >
          {t('settings.models.sync.refresh')}
        </Button>
      </DialogTrigger>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" disabled={disabled}>
          {t('settings.models.instances.manageModels')}
          {!!count && (
            <span className="rounded-radius-md bg-accent-soft px-space-xs text-xs text-accent-fg tabular-nums">
              {t('settings.models.sync.count', { total: count })}
            </span>
          )}
        </Button>
      </DialogTrigger>
      {open && (
        <DialogContent size="lg" modal>
          <DialogHeader>
            <DialogTitle className="break-all">
              {t('settings.models.sync.title')} · {instance.instance_name}
            </DialogTitle>
            <div className="flex flex-wrap items-center justify-between gap-space-xs text-xs text-fg-muted">
              <span>
                {live
                  ? t('settings.models.sync.both')
                  : t('settings.models.sync.static')}
                {catalog.dataUpdatedAt > 0 &&
                  !failed &&
                  ' · ' +
                    t('settings.models.sync.checked', {
                      time: new Date(catalog.dataUpdatedAt).toLocaleTimeString(
                        getCurrentLanguage(),
                      ),
                    })}
              </span>
              <div className="flex flex-wrap gap-space-xs">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => refresh(false)}
                  leftIcon={<RefreshCw aria-hidden className="size-icon-xs" />}
                >
                  {t('settings.models.sync.checkStatic')}
                </Button>
                {supportsRemote && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => refresh(true)}
                    leftIcon={
                      <CloudDownload aria-hidden className="size-icon-sm" />
                    }
                  >
                    {t('settings.models.sync.checkRemote')}
                  </Button>
                )}
              </div>
            </div>
          </DialogHeader>
          {failed ? (
            <DialogBody>
              <div
                role="alert"
                className="space-y-space-sm text-sm text-danger-fg"
              >
                <p>
                  {t(
                    live && remote.isError
                      ? 'settings.models.sync.remoteFailed'
                      : 'settings.models.defaultsModelsFailed',
                  )}
                </p>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => refresh(live)}
                >
                  {t('common.retry')}
                </Button>
              </div>
            </DialogBody>
          ) : !catalog.data || !owned || (busy && !mutation.isPending) ? (
            <DialogBody>
              <output>
                {t(
                  live ? 'settings.models.sync.discovering' : 'common.loading',
                )}
              </output>
            </DialogBody>
          ) : (
            <CatalogSelection
              key={catalog.data.version}
              drafts={drafts}
              instance={instance}
              catalog={catalog.data}
              owned={owned}
              gatewayDefault={gatewayDefault}
              mutation={mutation}
            />
          )}
        </DialogContent>
      )}
    </Dialog>
  )
}

function CatalogSelection({
  drafts,
  catalog,
  instance,
  owned,
  mutation,
  gatewayDefault,
}: Props & {
  drafts: ReturnType<typeof useCatalogDrafts>
  catalog: InstanceCatalog
  owned: TenantModel[]
  mutation: ReturnType<typeof useModelProviderMutation<Feedback>>
}) {
  const { t } = useTranslation()
  const selectId = useId()
  const [term, setTerm] = useState('')
  const [type, setType] = useState<ModelType>()
  const [group, setGroup] = useState<Group>('available')
  const { selected, setSelected, edits } = drafts
  const [action, setAction] = useState<Action>()
  const [limit, setLimit] = useState(60)
  const rows = useMemo(
    () => compareConnectionModels(catalog.items, owned, edits),
    [catalog, owned, edits],
  )
  const adding = group === 'available'
  const query = term.trim().toLowerCase()
  const matches = rows[group].filter(
    ({ name, candidate, saved }) =>
      (!type ||
        saved?.model_types.includes(type) ||
        candidate?.model_types.includes(type)) &&
      (!query ||
        name.toLowerCase().includes(query) ||
        candidate?.display_name.toLowerCase().includes(query)),
  )
  const picked = rows.available
    .filter((row) => selected.has(row.name))
    .map((row) => row.name)
  const checked = matches.filter((row) => selected.has(row.name)).length
  const setItems = (items: ModelRow[], choose: boolean) => {
    mutation.reset()
    setSelected((previous) => {
      const next = new Set(previous)
      for (const item of items) {
        if (choose) next.add(item.name)
        else next.delete(item.name)
      }
      return next
    })
  }
  const submit = () => {
    if (!action || mutation.isPending) return
    mutation.mutate(
      async () => {
        if (action.kind === 'add') {
          const additions = new Set(action.names)
          const result = await modelProvidersAPI.importModels(
            instance.provider_name,
            instance.id,
            {
              version: catalog.version,
              remote: catalog.remote,
              models: catalog.items
                .filter((item) => additions.has(item.model_name))
                .map((item) =>
                  discoveredModelRegistration(
                    edits.get(item.model_name) ?? item,
                  ),
                ),
            },
          )
          return { added: result.added.length, skipped: result.skipped.length }
        }
        await modelProvidersAPI.deleteModel(
          instance.provider_name,
          instance.id,
          action.names,
        )
        return 'removed'
      },
      {
        onSuccess: () => {
          if (action.kind === 'add') drafts.reset(action.names)
          setAction(undefined)
        },
      },
    )
  }
  const conflict =
    action?.kind === 'add' &&
    mutation.error instanceof APIError &&
    mutation.error.status === 409
  return (
    <>
      <DialogBody className="space-y-space-sm">
        {!action && mutation.isError && (
          <p role="alert" className="text-sm text-danger-fg">
            {t('settings.models.sync.conflict')}
          </p>
        )}
        <div className="flex flex-wrap gap-space-xs">
          {groups.map((key) => (
            <Button
              key={key}
              size="sm"
              variant={group === key ? 'secondary' : 'ghost'}
              aria-pressed={group === key}
              disabled={mutation.isPending}
              onClick={() => {
                setGroup(key)
                setLimit(60)
                setType(undefined)
                setTerm('')
              }}
            >
              {t(`settings.models.sync.${key}`)}{' '}
              <span className="text-fg-muted tabular-nums">
                {rows[key].length}
              </span>
            </Button>
          ))}
        </div>
        {group === 'changed' && (
          <p className="text-xs text-fg-muted">
            {t('settings.models.sync.changedHint')}
          </p>
        )}
        {group === 'outside' && (
          <p className="text-xs text-fg-muted">
            {t('settings.models.sync.outsideHint')}
          </p>
        )}
        <Input
          type="search"
          aria-label={t('settings.models.workspace.filterModels')}
          placeholder={t('settings.models.workspace.filterModels')}
          value={term}
          onChange={(event) => {
            setTerm(event.target.value)
            setLimit(60)
          }}
        />
        <fieldset
          aria-label={t('settings.models.filterCapabilities')}
          className="flex flex-wrap gap-space-xs"
        >
          {modelTypeSchema.options
            .filter((capability) =>
              rows[group].some(
                ({ candidate, saved }) =>
                  candidate?.model_types.includes(capability) ||
                  saved?.model_types.includes(capability),
              ),
            )
            .map((capability) => (
              <Button
                key={capability}
                size="sm"
                variant={type === capability ? 'secondary' : 'outline'}
                aria-pressed={type === capability}
                onClick={() => {
                  setType(type === capability ? undefined : capability)
                  setLimit(60)
                }}
              >
                <ModelCapability type={capability} />
              </Button>
            ))}
        </fieldset>
        {adding && matches.length > 0 && (
          <label
            htmlFor={selectId}
            className="flex items-center gap-space-sm py-space-xs text-sm text-fg-muted"
          >
            <Checkbox
              id={selectId}
              checked={
                checked === matches.length
                  ? true
                  : checked
                    ? 'indeterminate'
                    : false
              }
              onCheckedChange={(value) => setItems(matches, value)}
            />
            {t('settings.models.sync.selectMatches', { total: matches.length })}
          </label>
        )}
        {!matches.length && (
          <p className="py-space-lg text-center text-sm text-fg-muted">
            {t(
              adding && !term && !type
                ? 'settings.models.sync.none'
                : 'common.noResults',
            )}
          </p>
        )}
        <ul className="divide-y divide-line-subtle">
          {matches.slice(0, limit).map((row) => (
            <li
              key={row.name}
              className="flex items-start gap-space-sm py-space-sm text-sm"
            >
              {adding && (
                <Checkbox
                  className="mt-space-2xs"
                  aria-label={row.name}
                  checked={selected.has(row.name)}
                  onCheckedChange={(value) => setItems([row], value)}
                />
              )}
              <CatalogItem
                row={row}
                compare={group === 'changed'}
                edited={adding && edits.has(row.name)}
              />
              {adding &&
                row.candidate &&
                instance.provider_name !== 'Kling' && (
                  <EditCandidate
                    provider={instance.provider_name}
                    model={row.candidate}
                    edit={(draft) => {
                      mutation.reset()
                      if (type && !draft.model_types.includes(type))
                        setType(undefined)
                      drafts.update(draft)
                    }}
                  />
                )}
            </li>
          ))}
        </ul>
        {limit < matches.length && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLimit(limit + 60)}
          >
            {t('settings.models.sync.more')}
          </Button>
        )}
        {group === 'registered' && matches.length > 100 && (
          <p className="text-xs text-fg-muted">
            {t('settings.models.instances.removeLimit')}
          </p>
        )}
      </DialogBody>
      {(adding || group === 'registered' || mutation.data) && (
        <DialogFooter className="flex-wrap">
          {mutation.data && (
            <output className="mr-auto inline-flex items-center gap-space-xs text-sm text-success-fg">
              <CheckCircle2 aria-hidden className="size-icon-sm" />
              {mutation.data === 'removed'
                ? t('settings.models.instances.batchSaved')
                : t('settings.models.sync.result', mutation.data)}
            </output>
          )}
          {adding && (
            <>
              {!!picked.length && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelected(new Set())}
                >
                  {t('settings.models.discovery.clearSelection')}
                </Button>
              )}
              <Button
                size="sm"
                disabled={!picked.length || mutation.isPending}
                onClick={() => {
                  mutation.reset()
                  setAction({ kind: 'add', names: picked })
                }}
              >
                {t('settings.models.sync.add', { total: picked.length })}
              </Button>
            </>
          )}
          {group === 'registered' && (
            <Button
              variant="outline"
              className="text-danger-fg"
              size="sm"
              disabled={
                !matches.length || matches.length > 100 || mutation.isPending
              }
              onClick={() => {
                mutation.reset()
                setAction({
                  kind: 'remove',
                  names: matches.map((row) => row.name),
                })
              }}
            >
              {t('settings.models.instances.removeMatches', {
                total: matches.length,
              })}
            </Button>
          )}
        </DialogFooter>
      )}
      <ConfirmDialog
        open={!!action}
        pending={mutation.isPending}
        confirmDisabled={conflict}
        onOpenChange={(next) => {
          if (!next) {
            mutation.reset()
            setAction(undefined)
          }
        }}
        variant={action?.kind === 'remove' ? 'destructive' : 'default'}
        title={t(
          action?.kind === 'remove'
            ? 'settings.models.instances.removeConfirm'
            : 'settings.models.instances.addConfirm',
          { name: instance.instance_name, total: action?.names.length ?? 0 },
        )}
        onConfirm={submit}
      >
        <ul className="max-h-48 overflow-y-auto text-sm">
          {action?.names.map((name) => (
            <li key={name} className="break-all">
              {name}
            </li>
          ))}
        </ul>
        {action?.kind === 'add' && (
          <div className="space-y-space-xs text-sm text-fg-muted">
            <p>
              {t(
                gatewayDefault === undefined
                  ? 'settings.models.sync.gatewayUnknown'
                  : gatewayDefault
                    ? 'settings.models.sync.gatewayOn'
                    : 'settings.models.sync.gatewayOff',
              )}
            </p>
            <p>
              {t(
                catalog.remote
                  ? 'settings.models.sync.recheck'
                  : 'settings.models.sync.noProbe',
              )}
            </p>
          </div>
        )}
        {conflict ? (
          <p role="alert" className="text-sm text-danger-fg">
            {t('settings.models.sync.conflict')}
          </p>
        ) : (
          mutation.isError && <ModelMutationError error={mutation.error} />
        )}
      </ConfirmDialog>
    </>
  )
}
