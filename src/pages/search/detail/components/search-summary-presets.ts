import type { SearchConfig } from '@/types/search'

export enum SummaryPreset {
  DEFAULT = 'default',
  PRECISE = 'precise',
  BALANCED = 'balanced',
  CREATIVE = 'creative',
  CUSTOM = 'custom',
}

export type LLMSettingValue = {
  temperature: number
  top_p: number
  presence_penalty: number
  frequency_penalty: number
}

export const DEFAULT_LLM_SETTING: LLMSettingValue = {
  temperature: 0.1,
  top_p: 0.3,
  presence_penalty: 0.4,
  frequency_penalty: 0.7,
}

export const normalizeSummarySettings = (
  settings?: SearchConfig['llm_setting'],
) => ({
  temperature: settings?.temperature ?? DEFAULT_LLM_SETTING.temperature,
  top_p: settings?.top_p ?? DEFAULT_LLM_SETTING.top_p,
  presence_penalty:
    settings?.presence_penalty ?? DEFAULT_LLM_SETTING.presence_penalty,
  frequency_penalty:
    settings?.frequency_penalty ?? DEFAULT_LLM_SETTING.frequency_penalty,
  temperature_enabled: settings?.temperature_enabled ?? true,
  top_p_enabled: settings?.top_p_enabled ?? true,
  presence_penalty_enabled: settings?.presence_penalty_enabled ?? true,
  frequency_penalty_enabled: settings?.frequency_penalty_enabled ?? true,
  ...(settings?.max_tokens == null ? {} : { max_tokens: settings.max_tokens }),
})

export const SUMMARY_PRESET_MAP: Record<
  Exclude<SummaryPreset, SummaryPreset.CUSTOM>,
  LLMSettingValue
> = {
  [SummaryPreset.DEFAULT]: DEFAULT_LLM_SETTING,
  [SummaryPreset.PRECISE]: {
    temperature: 0.2,
    top_p: 0.7,
    presence_penalty: 0.1,
    frequency_penalty: 0.1,
  },
  [SummaryPreset.BALANCED]: {
    temperature: 0.5,
    top_p: 0.85,
    presence_penalty: 0.2,
    frequency_penalty: 0.3,
  },
  [SummaryPreset.CREATIVE]: {
    temperature: 0.9,
    top_p: 0.95,
    presence_penalty: 0.4,
    frequency_penalty: 0.4,
  },
}

export type LLMSettingField =
  'temperature' | 'top_p' | 'presence_penalty' | 'frequency_penalty'

export const matchSummaryPreset = (
  llmSetting?: SearchConfig['llm_setting'],
) => {
  const settings = normalizeSummarySettings(llmSetting)

  const keys: LLMSettingField[] = [
    'temperature',
    'top_p',
    'presence_penalty',
    'frequency_penalty',
  ]
  const allEnabled = keys.every((key) => settings[`${key}_enabled`])
  if (!allEnabled) return SummaryPreset.CUSTOM

  const isMatched = (preset: Exclude<SummaryPreset, SummaryPreset.CUSTOM>) => {
    const target = SUMMARY_PRESET_MAP[preset]
    return keys.every((key) => Math.abs(settings[key] - target[key]) < 0.0001)
  }

  if (isMatched(SummaryPreset.DEFAULT)) return SummaryPreset.DEFAULT
  if (isMatched(SummaryPreset.PRECISE)) return SummaryPreset.PRECISE
  if (isMatched(SummaryPreset.BALANCED)) return SummaryPreset.BALANCED
  if (isMatched(SummaryPreset.CREATIVE)) return SummaryPreset.CREATIVE
  return SummaryPreset.CUSTOM
}
