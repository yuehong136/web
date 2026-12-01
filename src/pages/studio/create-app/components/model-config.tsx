import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChatModelSelector } from '@/components/chat/ChatModelSelector'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { GenerationPresetType } from '@/constants/llm'
import { SLIDER_PRESETS } from '@/components/ui/slider-with-input.constants'
import type { MyLLMProvider } from '@/stores/model'
import type { AppLLMSetting } from '../types'
import { CenterConfigSection } from './center-config-section'
import { NumericField, ToggleField, type ConfigBindings } from './config-fields'

export interface ModelConfigProps extends ConfigBindings {
  models: MyLLMProvider
  loading: boolean
  error?: string
  preset: GenerationPresetType
  onPresetChange: (preset: GenerationPresetType) => void
  onSettingChange: <K extends keyof AppLLMSetting>(
    key: K,
    value: AppLLMSetting[K],
  ) => void
}
const fields = [
  ['temperature', 'temperature'],
  ['top_p', 'topP'],
  ['presence_penalty', 'presencePenalty'],
  ['frequency_penalty', 'frequencyPenalty'],
  ['max_tokens', 'maxTokens'],
] as const
export function ModelConfig({
  config,
  onChange,
  models,
  loading,
  error,
  preset,
  onPresetChange,
  onSettingChange,
}: ModelConfigProps) {
  const { t } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState(false)
  const count = fields.filter(
    ([field]) => config.llm_setting[`${field}_enabled`],
  ).length
  const modelDefault = 'model-default'
  return (
    <div className="@container mx-auto w-full max-w-xl space-y-space-base p-space-base">
      <div className="space-y-space-sm">
        <h2 className="text-base font-semibold text-fg">
          {t('studio.editor.modelChoice')}
        </h2>
        <ChatModelSelector
          valueMode="nameWithProvider"
          variant="compact"
          models={models}
          selectedModelName={config.llm_id}
          loading={loading}
          error={error}
          onSelect={(name) => {
            if (name) onChange('llm_id', name)
          }}
        />
      </div>
      <CenterConfigSection
        title={t('studio.editor.parameters')}
        open={open}
        onOpenChange={setOpen}
      >
        <fieldset className="space-y-space-sm">
          <legend className="mb-space-sm text-sm font-medium text-fg">
            {t('studio.editor.generationStyle')}
          </legend>
          <RadioGroup
            value={count ? preset : modelDefault}
            aria-label={t('studio.editor.generationStyle')}
            onValueChange={(value) => {
              if (value === modelDefault) {
                fields.forEach(([field]) =>
                  onSettingChange(`${field}_enabled`, false),
                )
                return
              }
              onPresetChange(value as GenerationPresetType)
            }}
            className="grid-cols-2 gap-space-xs @lg:grid-cols-4"
          >
            <Label
              htmlFor={`${id}-default`}
              className="col-span-2 flex cursor-pointer items-center gap-space-sm py-space-xs text-fg-muted @lg:col-span-4"
            >
              <RadioGroupItem id={`${id}-default`} value={modelDefault} />
              {t('studio.editor.generationDefault')}
            </Label>
            {[
              GenerationPresetType.Improvise,
              GenerationPresetType.Precise,
              GenerationPresetType.Balance,
              GenerationPresetType.Custom,
            ].map((value) => (
              <Label
                key={value}
                htmlFor={`${id}-${value}`}
                className={`flex cursor-pointer items-center gap-space-sm rounded-radius-md px-space-sm py-space-xs ${count && preset === value ? 'bg-accent-soft text-accent-fg' : 'text-fg-muted'}`}
              >
                <RadioGroupItem id={`${id}-${value}`} value={value} />
                {t(`studio.editor.${value}`)}
              </Label>
            ))}
          </RadioGroup>
          <p className="text-xs leading-relaxed text-fg-muted">
            {t('studio.editor.generationHint')}
          </p>
        </fieldset>
        {!!count && (
          <p className="text-xs text-fg-muted">
            {t('studio.editor.overrides', { count })}
          </p>
        )}
        {fields.map(([field, presetKey]) => {
          const definition = SLIDER_PRESETS[presetKey]
          return (
            <NumericField
              key={field}
              label={t(`studio.editor.${field}`)}
              hint={t(`studio.editor.${field}Hint`)}
              value={config.llm_setting[field] ?? definition.default}
              onChange={(value) => onSettingChange(field, value)}
              min={definition.min}
              max={definition.max}
              step={definition.step}
              inputOnly={field === 'max_tokens'}
              enabled={config.llm_setting[`${field}_enabled`] ?? false}
              onEnabledChange={(enabled) =>
                onSettingChange(`${field}_enabled`, enabled)
              }
            />
          )
        })}
      </CenterConfigSection>
      <ToggleField field="reasoning" config={config} onChange={onChange} />
    </div>
  )
}
