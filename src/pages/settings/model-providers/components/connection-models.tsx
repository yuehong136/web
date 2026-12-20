import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { modelProvidersAPI } from '@/api/llm-providers'
import {
  modelTypeSchema,
  type ModelInstance,
  type ModelType,
  type InstanceModelInput,
} from '@/api/llm-provider-types'
import { ModelCapabilities } from '@/components/models/model-capabilities'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogBody,
  DialogHeader,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  useCatalogModels,
  useModelProviderMutation,
  useTenantModels,
} from '@/hooks/use-model-provider-request'
import { ModelMutationError } from './model-mutation-error'

type Action =
  | { kind: 'add'; items: InstanceModelInput[] }
  | { kind: 'remove'; items: InstanceModelInput[] }

/** Always scope changes to this connection. Leave other registrations, IDs and secrets alone. */
export function ConnectionModels({ instance }: { instance: ModelInstance }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const mutation = useModelProviderMutation()
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (mutation.isPending) return
        mutation.reset()
        setOpen(next)
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          {t('settings.models.instances.manageModels')}
        </Button>
      </DialogTrigger>
      {open && <MatchingModels instance={instance} mutation={mutation} />}
    </Dialog>
  )
}

function MatchingModels({
  instance,
  mutation,
}: {
  instance: ModelInstance
  mutation: ReturnType<typeof useModelProviderMutation>
}) {
  const { t } = useTranslation()
  const [term, setTerm] = useState('')
  const [type, setType] = useState<ModelType>()
  const [action, setAction] = useState<Action>()
  const [failed, setFailed] = useState<InstanceModelInput[]>([])
  const [added, setAdded] = useState(0)
  const catalog = useCatalogModels(instance.provider_name, instance.region)
  const registered = useTenantModels()
  const reset = () => {
    mutation.reset()
    setAction(undefined)
  }
  const submit = () => {
    if (!action || mutation.isPending) return
    const rejected: InstanceModelInput[] = []
    mutation.mutate(
      async (current) => {
        if (action.kind === 'add') {
          for (const item of action.items) {
            if (!current())
              throw new DOMException('Request superseded', 'AbortError')
            try {
              await modelProvidersAPI.addModel(
                instance.provider_name,
                instance.id,
                item,
              )
            } catch {
              rejected.push(item)
            }
          }
        } else {
          await modelProvidersAPI.deleteModel(
            instance.provider_name,
            instance.id,
            action.items.map((item) => item.model_name),
          )
        }
      },
      {
        onSuccess: () => {
          setFailed(rejected)
          if (action.kind === 'add')
            setAdded(action.items.length - rejected.length)
          setAction(undefined)
        },
      },
    )
  }
  const owned = (registered.data ?? []).filter(
    (row) => row.instance_id === instance.id,
  )
  const models = new Map<string, InstanceModelInput>()
  for (const row of catalog.data ?? []) {
    const capabilities = modelTypeSchema
      .array()
      .nonempty()
      .safeParse(row.model_types)
    if (capabilities.success)
      models.set(row.name, {
        model_name: row.name,
        model_types: capabilities.data,
        is_tools: row.is_tools ?? false,
        max_tokens: row.max_tokens ?? 0,
      })
  }
  const names = new Set(owned.map((row) => row.name))
  for (const row of owned)
    models.set(row.name, {
      model_name: row.name,
      model_types: row.model_types,
      is_tools: row.is_tools,
      max_tokens: row.max_tokens,
    })
  const all = [...models.values()]
  const shown = all.filter(
    (row) =>
      (!type || row.model_types.includes(type)) &&
      row.model_name.toLowerCase().includes(term.trim().toLowerCase()),
  )
  const available = shown.filter((row) => !names.has(row.model_name))
  const installed = shown.filter((row) => names.has(row.model_name))
  const loading = catalog.isPending || registered.isPending
  const error = catalog.isError || registered.isError
  const busy = mutation.isPending || catalog.isFetching || registered.isFetching
  const choose = (next: Action) => {
    reset()
    setAction(next)
  }
  return (
    <DialogContent size="lg" modal>
      <DialogHeader>
        <DialogTitle>
          {t('settings.models.instances.manageModels')} ·{' '}
          {instance.instance_name}
        </DialogTitle>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-space-sm">
        {error ? (
          <div role="alert">
            {t('settings.models.defaultsModelsFailed')}
            <Button
              variant="outline"
              onClick={() => {
                void catalog.refetch()
                void registered.refetch()
              }}
            >
              {t('common.retry')}
            </Button>
          </div>
        ) : loading ? (
          <p>{t('common.loading')}</p>
        ) : (
          <>
            <Input
              type="search"
              aria-label={t('settings.models.workspace.filterModels')}
              placeholder={t('settings.models.workspace.filterModels')}
              value={term}
              onChange={(event) => setTerm(event.target.value)}
            />
            <fieldset
              aria-label={t('settings.models.filterCapabilities')}
              className="flex flex-wrap gap-space-xs"
            >
              {modelTypeSchema.options
                .filter((capability) =>
                  all.some((item) => item.model_types.includes(capability)),
                )
                .map((capability) => (
                  <Button
                    key={capability}
                    size="sm"
                    variant={type === capability ? 'default' : 'outline'}
                    aria-pressed={type === capability}
                    onClick={() =>
                      setType(type === capability ? undefined : capability)
                    }
                  >
                    {t(`common.modelPicker.capabilities.${capability}`)}
                  </Button>
                ))}
            </fieldset>
            <div className="flex flex-wrap gap-space-sm">
              <Button
                size="sm"
                disabled={busy || !available.length}
                onClick={() => choose({ kind: 'add', items: available })}
              >
                {t('settings.models.instances.addMatches', {
                  total: available.length,
                })}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-danger-fg"
                disabled={busy || !installed.length || installed.length > 100}
                onClick={() => choose({ kind: 'remove', items: installed })}
              >
                {t('settings.models.instances.removeMatches', {
                  total: installed.length,
                })}
              </Button>
            </div>
            {installed.length > 100 && (
              <p className="text-xs text-fg-muted">
                {t('settings.models.instances.removeLimit')}
              </p>
            )}
            {failed.length ? (
              <div
                role="alert"
                className="space-y-space-sm text-sm text-danger-fg"
              >
                {t('settings.models.instances.batchFailed', { added })}
                <p className="break-all">
                  {failed.map((item) => item.model_name).join(', ')}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={
                    busy || failed.every((item) => names.has(item.model_name))
                  }
                  onClick={() =>
                    choose({
                      kind: 'add',
                      items: failed.filter(
                        (item) => !names.has(item.model_name),
                      ),
                    })
                  }
                >
                  {t('common.retry')}
                </Button>
              </div>
            ) : (
              mutation.isSuccess && (
                <output className="text-sm text-success-fg">
                  {t('settings.models.instances.batchSaved')}
                </output>
              )
            )}
            {!shown.length && <p>{t('common.noResults')}</p>}
            <ul className="max-h-[45dvh] overflow-y-auto">
              {shown.map((item) => (
                <li
                  key={item.model_name}
                  className="flex flex-wrap items-center gap-space-sm border-b border-line-subtle py-space-sm text-sm"
                >
                  <span className="min-w-0 flex-1 basis-40 break-all">
                    {item.model_name}
                  </span>
                  <ModelCapabilities
                    types={item.model_types}
                    visibleTypes={2}
                    tools={item.is_tools}
                  />
                  <span className="text-xs text-fg-muted">
                    {t(
                      names.has(item.model_name)
                        ? 'settings.models.instances.registered'
                        : 'settings.models.instances.eligible',
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <ConfirmDialog
          open={!!action}
          onOpenChange={(next) => {
            if (!next) reset()
          }}
          pending={mutation.isPending}
          variant={action?.kind === 'remove' ? 'destructive' : 'default'}
          title={t(
            action?.kind === 'remove'
              ? 'settings.models.instances.removeConfirm'
              : 'settings.models.instances.addConfirm',
            {
              name: instance.instance_name,
              total: action?.items.length ?? 0,
            },
          )}
          onConfirm={submit}
        >
          <ul className="max-h-48 overflow-y-auto text-sm">
            {action?.items.map((item) => (
              <li key={item.model_name} className="break-all">
                {item.model_name}
              </li>
            ))}
          </ul>
          {mutation.isError && <ModelMutationError error={mutation.error} />}
        </ConfirmDialog>
      </DialogBody>
    </DialogContent>
  )
}
