import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Undo2 } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { defaultModelStatus } from './default-model-status'
import { DefaultModelRow } from './default-model-row'
import { ModelHelp, MODEL_SETUP_GUIDE } from './model-help'
import {
  AppScene,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns'
import { type MyLLMProvider } from '@/stores/model'
import { useDefaultModelRequest } from '@/hooks/use-default-model-request'
import {
  embeddingOptions,
  modelOptions,
} from '@/components/models/model-select-options'
import { ModelSelect } from '@/components/models/model-select'
import type { TenantInfo } from '@/types/team'
import type { TenantModelSettings } from '@/api/auth'
import type { ModelDefault } from '@/api/llm-provider-types'

const MODEL_FIELDS = [
  {
    field: 'llm_id',
    name: 'chat',
    types: ['chat'],
    required: false,
  },
  { field: 'embd_id', name: 'embedding', types: ['embedding'] },
  { field: 'img2txt_id', name: 'vision', types: ['image2text'] },
  { field: 'asr_id', name: 'speech', types: ['speech2text'] },
  { field: 'rerank_id', name: 'rerank', types: ['rerank'] },
  { field: 'tts_id', name: 'tts', types: ['tts'] },
  { field: 'ocr_id', name: 'ocr', types: ['ocr'] },
] as const

type ModelField = (typeof MODEL_FIELDS)[number]['field']
const defaultModelsSchema = z.object({
  llm_id: z.string(),
  embd_id: z.string(),
  img2txt_id: z.string(),
  asr_id: z.string(),
  rerank_id: z.string(),
  tts_id: z.string(),
  ocr_id: z.string(),
})
type ModelValues = z.infer<typeof defaultModelsSchema>
/** One use and the model chosen for it (`''` clears it). */
type Change = { field: ModelField; value: string }

function getModelValues(tenant: TenantInfo): ModelValues {
  return Object.fromEntries(
    MODEL_FIELDS.map(({ field }) => [field, tenant[field] ?? '']),
  ) as ModelValues
}

export function SystemSetting() {
  const { t } = useTranslation()
  const request = useDefaultModelRequest()
  const models = request.inventory
  if (!request.tenantInfo) {
    if (request.isError)
      return (
        <PageErrorState
          scene={AppScene.CONSOLE}
          compact
          title={t('settings.models.defaultsLoadFailed')}
          description={null}
          retryLabel={t('common.retry')}
          onRetry={() => {
            void request.refetch()
          }}
        />
      )
    return (
      <PageLoadingState
        scene={AppScene.CONSOLE}
        compact
        title={t('common.loading')}
        description={null}
      />
    )
  }
  return (
    <DefaultModelsForm
      key={request.tenantInfo.tenant_id}
      tenant={request.tenantInfo}
      defaultModels={request.defaultModels}
      builtinChoice={request.builtinEmbedding}
      models={models.myLLMs}
      saving={request.update.isPending}
      modelsFailed={models.isError}
      modelsLoading={models.isLoading || models.isPending || models.isPaused}
      retryModels={() => {
        void models.refetch()
      }}
      onSave={(values) => request.update.mutateAsync(values)}
    />
  )
}

function DefaultModelsForm({
  tenant,
  defaultModels,
  builtinChoice,
  models,
  saving,
  modelsFailed,
  modelsLoading,
  retryModels,
  onSave,
}: {
  tenant: TenantInfo
  defaultModels: ModelDefault[]
  builtinChoice?: string
  models: MyLLMProvider
  saving: boolean
  modelsFailed: boolean
  modelsLoading: boolean
  retryModels: () => void
  onSave: (values: TenantModelSettings) => Promise<unknown>
}) {
  const { t } = useTranslation()
  const headingId = useId()
  const current = useMemo(() => getModelValues(tenant), [tenant])
  const form = useForm<ModelValues>({
    resolver: zodResolver(defaultModelsSchema),
    defaultValues: current,
    values: current,
    resetOptions: { keepDirtyValues: true },
  })
  const values = { ...current, ...useWatch({ control: form.control }) }
  const builtinEmbedding = defaultModels.find(
    (model) =>
      model.model_type === 'embedding' &&
      model.model_id === '' &&
      model.enable &&
      !builtinChoice &&
      model.model_provider === 'Builtin' &&
      model.model_instance === 'default' &&
      Boolean(model.model_name) &&
      values.embd_id === '',
  )
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>(
    'idle',
  )
  // The choice that could not be saved, kept selected so it can be retried.
  const [failed, setFailed] = useState<Change | null>(null)
  // What the last saved choice replaced.
  const [undo, setUndo] = useState<Change | null>(null)
  const active = useRef(false)
  // Choices are written one after another, in the order they were made.
  const queue = useRef<Promise<void>>(Promise.resolve())
  const waiting = useRef(0)
  const anyFailed = useRef(false)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  const options = Object.fromEntries(
    MODEL_FIELDS.map(({ field, types }) => [
      field,
      field === 'embd_id'
        ? embeddingOptions(models, builtinChoice)
        : modelOptions(models, types),
    ]),
  ) as Record<ModelField, ReturnType<typeof modelOptions>>

  /** Selects a model for one use and saves just that use at once. */
  const commit = ({ field, value }: Change, undoable = true) => {
    const previous = current[field]
    form.setValue(field, value, { shouldDirty: true })
    setFailed(null)
    setUndo(null)
    setStatus('saving')
    if (waiting.current === 0) anyFailed.current = false
    waiting.current += 1
    queue.current = queue.current.then(async () => {
      let saved = false
      try {
        await onSave({
          tenant_id: tenant.tenant_id,
          name: tenant.name,
          [field]: value,
        })
        saved = true
      } catch {
        anyFailed.current = true
      }
      waiting.current -= 1
      if (!active.current) return
      if (saved) {
        form.resetField(field, { defaultValue: value })
        setUndo(undoable ? { field, value: previous } : null)
      } else setFailed({ field, value })
      if (waiting.current === 0)
        setStatus(anyFailed.current ? 'failed' : 'saved')
    })
  }
  const pending = status === 'saving' || saving

  const uncertain = modelsLoading || modelsFailed
  const slots = MODEL_FIELDS.map((config) => {
    const builtin = config.field === 'embd_id' ? builtinEmbedding : undefined
    const unresolved =
      !uncertain &&
      !builtin &&
      !values[config.field] &&
      defaultModels.some(
        (model) =>
          model.model_type === config.types[0] &&
          !!(model.model_id || model.model_name),
      )
    const status = unresolved
      ? 'unavailable'
      : defaultModelStatus(values[config.field], options[config.field], {
          uncertain,
          builtin: Boolean(builtin),
        })
    return { config, builtin, status, unresolved }
  })
  const setCount = slots.filter(({ status }) => status === 'set').length
  return (
    <form
      aria-busy={pending || undefined}
      onSubmit={(event) => event.preventDefault()}
    >
      <section
        aria-labelledby={headingId}
        data-slot="default-models"
        className="flex flex-col gap-space-sm rounded-radius-xl border border-line-subtle bg-raised p-space-md"
      >
        <div className="flex flex-wrap items-center gap-x-space-md gap-y-space-xs">
          <h2 id={headingId} className="text-sm font-semibold text-fg">
            {t('settings.models.defaults')}
          </h2>
          {uncertain ? null : (
            <DefaultsProgress set={setCount} total={slots.length} />
          )}
          <ModelHelp>{MODEL_SETUP_GUIDE}</ModelHelp>
          <span className="flex-1" aria-hidden="true" />
          <output className="text-xs text-fg-muted">
            {t(
              status === 'saving'
                ? 'common.saving'
                : status === 'saved'
                  ? 'settings.models.defaultsSaved'
                  : 'settings.models.defaultsAutosave',
            )}
          </output>
          {undo && status === 'saved' ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              leftIcon={<Undo2 aria-hidden className="size-icon-sm" />}
              onClick={() => commit(undo, false)}
            >
              {t('settings.models.defaultsUndo')}
            </Button>
          ) : null}
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(30rem,100%),1fr))] gap-x-space-lg gap-y-space-2xs">
          {slots.map(({ config, builtin, status, unresolved }) => {
            const label = t(
              `settings.models.defaultFields.${config.name}.label`,
            )
            const attention = status === 'missing' || status === 'unavailable'
            return (
              <DefaultModelRow
                key={config.field}
                kind={config.types[0]}
                attention={attention}
                label={
                  <>
                    {label}
                    {'required' in config && config.required ? (
                      <span aria-hidden className="ml-space-2xs text-danger-fg">
                        *
                      </span>
                    ) : null}
                  </>
                }
                hint={
                  builtin ? (
                    t('settings.models.defaultsBuiltin', {
                      model: builtin.model_name,
                      instance: builtin.model_instance,
                    })
                  ) : (
                    <ModelHelp>
                      {status === 'missing'
                        ? t(
                            `settings.models.defaultFields.${config.name}.missing`,
                          )
                        : status === 'unavailable'
                          ? t('settings.models.defaultUnavailableHint')
                          : t(
                              `settings.models.defaultFields.${config.name}.hint`,
                            )}
                    </ModelHelp>
                  )
                }
              >
                <ModelSelect
                  ariaLabel={label}
                  triggerClassName={cn(
                    'w-full',
                    attention && 'border-warning-line',
                  )}
                  value={builtin ? '' : values[config.field]}
                  {...options[config.field]}
                  loading={modelsLoading}
                  error={modelsFailed}
                  showStatus={false}
                  onChange={(value) =>
                    commit({ field: config.field, value }, !unresolved)
                  }
                  placeholder={t('settings.models.defaultsSelect')}
                  emptyText={t('settings.models.defaultsEmpty')}
                  searchPlaceholder={t('common.search')}
                  allowClear
                />
                {unresolved && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={t('common.modelPicker.clear', { name: label })}
                    disabled={pending}
                    onClick={() =>
                      commit({ field: config.field, value: '' }, false)
                    }
                  >
                    {t('common.clear')}
                  </Button>
                )}
              </DefaultModelRow>
            )
          })}
        </div>
        {modelsLoading ? (
          <output className="border-t border-line-subtle pt-space-sm text-sm text-fg-muted">
            {t('common.modelPicker.loading')}
          </output>
        ) : null}
        {modelsFailed ? (
          <div className="flex items-center justify-between gap-space-sm border-t border-line-subtle pt-space-sm text-sm text-fg-muted">
            <span>{t('settings.models.defaultsModelsFailed')}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={retryModels}
            >
              {t('common.retry')}
            </Button>
          </div>
        ) : null}
        {status === 'failed' && failed ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-space-sm border-t border-line-subtle pt-space-sm text-sm text-danger-fg"
          >
            <span>{t('settings.models.defaultsSaveFailed')}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => commit(failed)}
            >
              {t('common.retry')}
            </Button>
          </div>
        ) : null}
      </section>
    </form>
  )
}

/** "6 / 7 set" with a small bar; the count is the accessible part. */
function DefaultsProgress({ set, total }: { set: number; total: number }) {
  const { t } = useTranslation()
  return (
    <span className="flex items-center gap-space-sm text-xs text-fg-muted tabular-nums">
      <span
        aria-hidden
        className="h-1.5 w-24 overflow-hidden rounded-radius-full bg-sunken"
      >
        <span
          className="block h-full rounded-radius-full bg-success-fg"
          style={{ width: `${(set / total) * 100}%` }}
        />
      </span>
      {t('settings.models.defaultsProgress', { set, total })}
    </span>
  )
}
