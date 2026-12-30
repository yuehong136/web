import type { TFunction } from 'i18next'
import type { TenantModel } from '@/api/llm-provider-types'
import type { GatewayCatalog, GatewayCatalogModel } from '@/api/model-gateway'
import { getCurrentLanguage } from '@/locales/i18n'
import {
  modelStatusView,
  type StatusTone,
} from '@/pages/settings/model-gateway/components/models/model-status'

/** Gateway catalog rows by the tenant model ID they describe. */
export type GatewayIndex = ReadonlyMap<string, GatewayCatalogModel>

/**
 * The gateway keeps health, price and call counts of every registered model.
 * Accounts that may not read it (or servers without the gateway) get an empty
 * index, and the page shows the models without those columns' values.
 */
export const gatewayIndex = (
  catalog: GatewayCatalog | undefined,
): GatewayIndex =>
  new Map((catalog?.models ?? []).map((model) => [model.model_id, model]))

export interface ProviderModelStatus {
  tone: StatusTone
  /** A word or two for the table. */
  label: string
  /** The whole story, for the tooltip. */
  detail: string | null
}

/** What the health column says about one configured model. */
export function providerModelStatus(
  t: TFunction,
  model: Pick<TenantModel, 'status' | 'effective_status' | 'model_types'>,
  entry: GatewayCatalogModel | undefined,
): ProviderModelStatus {
  if (model.status !== 'active')
    return {
      tone: 'neutral',
      label: t('settings.models.health.off'),
      detail: null,
    }
  if (!model.model_types.length)
    return {
      tone: 'neutral',
      label: t('settings.models.health.unchecked'),
      detail: t('settings.models.instances.setTypeHint'),
    }
  if (model.effective_status !== 'active')
    return {
      tone: 'neutral',
      label: t('settings.models.health.connectionOff'),
      detail: t('settings.models.health.connectionOffHint'),
    }
  if (!entry?.health)
    return {
      tone: 'neutral',
      label: t('settings.models.health.unchecked'),
      detail: t('settings.models.health.uncheckedHint'),
    }
  // Whether the gateway serves the model is the gateway page's concern; here
  // only the upstream's answer matters.
  return modelStatusView(t, { ...entry, state: 'callable' })
}

const RANK: Record<StatusTone, number> = {
  neutral: 0,
  success: 1,
  warning: 2,
  danger: 3,
}

/** The most serious tone: a provider is as healthy as its worst model. */
export const worstTone = (tones: readonly StatusTone[]): StatusTone =>
  tones.reduce<StatusTone>(
    (worst, tone) => (RANK[tone] > RANK[worst] ? tone : worst),
    'neutral',
  )

/** The tone of a set of models, e.g. one connection or one provider. */
export const modelsTone = (
  t: TFunction,
  models: readonly TenantModel[],
  index: GatewayIndex,
): StatusTone =>
  worstTone(
    models.map(
      (model) => providerModelStatus(t, model, index.get(model.id)).tone,
    ),
  )

/** "128K": the context window, preferring the gateway's listing. */
export function contextLabel(
  model: Pick<TenantModel, 'max_tokens'>,
  entry: GatewayCatalogModel | undefined,
): string | null {
  const tokens = entry?.max_input_tokens || model.max_tokens
  if (!tokens) return null
  return new Intl.NumberFormat(getCurrentLanguage(), {
    notation: 'compact',
    maximumFractionDigits: 0,
  }).format(tokens)
}
