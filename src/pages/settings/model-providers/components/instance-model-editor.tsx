import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  modelTypeSchema,
  type CatalogModel,
  type ModelType,
  type InstanceModelInput,
  type TenantModel,
} from '@/api/llm-provider-types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { SoMarkModelOptions } from './somark-fields'
import { soMarkOptions } from './somark-config'
import { toggleModelType } from './provider-form-schema'
const gatewayTypes: ModelType[] = [
  'chat',
  'embedding',
  'rerank',
  'image2text',
  'tts',
  'speech2text',
]
const EMPTY_NAMES: ReadonlySet<string> = new Set()

export function InstanceModelEditor({
  onSubmit,
  provider,
  draft,
  pending = false,
  submitLabel,
  existingNames = EMPTY_NAMES,
  candidates,
  model,
  onCancel,
}: {
  provider?: string
  draft?: InstanceModelInput
  onSubmit: (model: InstanceModelInput) => void | Promise<void>
  pending?: boolean
  submitLabel: string
  existingNames?: ReadonlySet<string>
  /** The provider's catalog models to offer by name; choosing one fills in what the catalog declares. */
  candidates?: readonly CatalogModel[]
  model?: Pick<
    TenantModel,
    'name' | 'model_types' | 'max_tokens' | 'is_tools' | 'extra'
  >
  onCancel?: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const parser = provider === 'SoMark'
  const [options, setOptions] = useState(() =>
    soMarkOptions(parser ? (model?.extra ?? draft?.extra) : undefined),
  )
  const kling = provider === 'Kling'
  const speechOnly = provider === 'FunASR'
  const allowedTypes: readonly ModelType[] = parser
    ? ['ocr']
    : kling
      ? ['image_generation', 'video_generation']
      : speechOnly
        ? ['speech2text']
        : provider === 'New API' || provider === 'RAGcon'
          ? gatewayTypes
          : modelTypeSchema.options
  const [name, setName] = useState(model?.name ?? draft?.model_name ?? '')
  const [types, setTypes] = useState<ModelType[]>(
    model?.model_types ??
      draft?.model_types ??
      (parser ? ['ocr'] : kling ? [] : speechOnly ? ['speech2text'] : ['chat']),
  )
  const [tokens, setTokens] = useState<number | undefined>(
    model?.max_tokens ?? draft?.max_tokens ?? 0,
  )
  const [tools, setTools] = useState(
    model?.is_tools ?? draft?.is_tools ?? false,
  )
  const [failed, setFailed] = useState(false)
  return (
    <form
      inert={pending}
      className="flex min-h-0 flex-col gap-space-base overflow-y-auto px-space-lg pb-space-lg"
      onSubmit={async (event) => {
        event.preventDefault()
        if (pending) return
        setFailed(false)
        if (
          !name.trim() ||
          (kling &&
            !model &&
            !candidates?.some((candidate) => candidate.name === name.trim())) ||
          !types.length ||
          types.some((type) => !allowedTypes.includes(type)) ||
          tokens === undefined ||
          !Number.isSafeInteger(tokens) ||
          tokens < 0 ||
          tokens > 2147483647 ||
          (!model && existingNames.has(name.trim()))
        ) {
          setFailed(true)
          return
        }
        try {
          await onSubmit({
            model_name: name.trim(),
            model_types: types,
            max_tokens: tokens,
            is_tools: !parser && !types.includes('video_generation') && tools,
            ...(parser
              ? { extra: { ...options, somark_cs_format: 'image' } }
              : {}),
          })
        } catch {
          setFailed(true)
        }
      }}
    >
      <Label htmlFor={`${id}-name`}>
        {t('settings.models.localModel.name')}
      </Label>
      <Input
        id={`${id}-name`}
        value={name}
        list={candidates?.length ? `${id}-candidates` : undefined}
        onChange={(event) => {
          setName(event.target.value)
          const known = candidates?.find(
            (candidate) => candidate.name === event.target.value.trim(),
          )
          if (!known) return
          setTypes(
            allowedTypes.filter((type) => known.model_types.includes(type)),
          )
          setTokens(known.context_length ?? 0)
          setTools(known.is_tools ?? false)
        }}
        required
        autoFocus={!model && !draft}
        disabled={!!model || !!draft}
      />
      {candidates?.length ? (
        // Any other name can still be typed: a catalog never lists every model.
        <datalist id={`${id}-candidates`}>
          {candidates.map((candidate) => (
            <option key={candidate.name}>{candidate.name}</option>
          ))}
        </datalist>
      ) : null}
      {parser ? (
        <SoMarkModelOptions options={options} onChange={setOptions} expanded />
      ) : (
        <>
          <fieldset disabled={kling} className="flex flex-wrap gap-space-sm">
            <legend>{t('settings.models.localModel.type')}</legend>
            {allowedTypes.map((type) => (
              <label
                key={type}
                htmlFor={`${id}-${type}`}
                className="flex items-center gap-space-xs"
              >
                <Checkbox
                  id={`${id}-${type}`}
                  checked={types.includes(type)}
                  onCheckedChange={(checked) =>
                    setTypes((current) =>
                      toggleModelType(current, type, checked === true),
                    )
                  }
                />
                {t(`common.modelPicker.capabilities.${type}`)}
              </label>
            ))}
          </fieldset>
          <Label htmlFor={`${id}-tokens`}>
            {t('settings.models.instances.maxTokens')}
          </Label>
          <Input
            disabled={kling}
            type="number"
            id={`${id}-tokens`}
            value={tokens ?? ''}
            onChange={(event) =>
              setTokens(
                event.target.value === ''
                  ? undefined
                  : Number(event.target.value),
              )
            }
            min={0}
            step={1}
            max={2147483647}
          />
          {!kling && !types.includes('video_generation') && (
            <label
              htmlFor={`${id}-tools`}
              className="flex items-center gap-space-sm"
            >
              <Checkbox
                id={`${id}-tools`}
                checked={tools}
                onCheckedChange={(checked) => setTools(checked === true)}
              />
              {t('settings.models.localModel.tools')}
            </label>
          )}
        </>
      )}
      {failed && (
        <p role="alert" className="text-danger-fg">
          {t(
            !types.length
              ? 'settings.models.instances.modelTypeRequired'
              : !model && existingNames.has(name.trim())
                ? 'settings.models.discovery.duplicate'
                : 'settings.models.instances.failed',
          )}
        </p>
      )}
      <div className="flex justify-end gap-space-sm">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        )}
        <Button type="submit" loading={pending} disabled={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
