import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  modelTypeSchema,
  type ModelType,
  type InstanceModelInput,
  type TenantModel,
} from '@/api/llm-provider-types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
const EMPTY_NAMES: ReadonlySet<string> = new Set()

export function InstanceModelEditor({
  onSubmit,
  pending = false,
  submitLabel,
  existingNames = EMPTY_NAMES,
  model,
  onCancel,
}: {
  onSubmit: (model: InstanceModelInput) => void | Promise<void>
  pending?: boolean
  submitLabel: string
  existingNames?: ReadonlySet<string>
  model?: Pick<TenantModel, 'name' | 'model_types' | 'max_tokens'>
  onCancel?: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [name, setName] = useState(model?.name ?? '')
  const [types, setTypes] = useState<ModelType[]>(
    model?.model_types ?? ['chat'],
  )
  const [tokens, setTokens] = useState<number | undefined>(
    model?.max_tokens ?? 0,
  )
  const [tools, setTools] = useState(false)
  const [failed, setFailed] = useState(false)
  return (
    <form
      inert={pending}
      className="flex flex-col gap-space-base px-space-lg pb-space-lg"
      onSubmit={async (event) => {
        event.preventDefault()
        if (pending) return
        setFailed(false)
        if (
          !name.trim() ||
          !types.length ||
          tokens === undefined ||
          !Number.isSafeInteger(tokens) ||
          tokens < 0 ||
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
            is_tools: tools,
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
        onChange={(event) => setName(event.target.value)}
        required
        autoFocus={!model}
        disabled={!!model}
      />
      <fieldset className="flex flex-wrap gap-space-sm">
        <legend>{t('settings.models.localModel.type')}</legend>
        {modelTypeSchema.options.map((type) => (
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
                  checked
                    ? [...current, type]
                    : current.filter((item) => item !== type),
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
        type="number"
        id={`${id}-tokens`}
        value={tokens ?? ''}
        onChange={(event) =>
          setTokens(
            event.target.value === '' ? undefined : Number(event.target.value),
          )
        }
        min={0}
        step={1}
        disabled={!!model}
      />
      {!model && (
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
