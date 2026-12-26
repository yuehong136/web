import type { SelectOption } from '@/components/ui/select-with-search'
import { ProviderIcon } from '@/components/ui/provider-icon'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import {
  getLLMModelLabel,
  getLLMModelValue,
  legacyInstanceAlias,
  type LLMValueMode,
  type MyLLMModel,
  type MyLLMProvider,
  isLLMModelEnabled,
} from '@/stores/model'
import { useTranslation } from 'react-i18next'
import { getCurrentLanguage } from '@/locales/i18n'
import { ModelCapabilities } from './model-capabilities'

export type ModelOption = SelectOption & {
  aliases?: string[]
  /** A view of the tenant catalogue, excluding credentials and endpoint data. */
  capabilities?: {
    provider: string
    tools?: boolean
    vision: boolean
    tokens?: number
  }
}

/** A provider group heading: logo tile and name (the name stays searchable). */
export function ModelProviderGroupLabel({ provider }: { provider: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-space-xs">
      <span aria-hidden className="inline-flex">
        <ProviderLogo provider={provider} size="xs" />
      </span>
      <span className="truncate">{provider}</span>
    </span>
  )
}

/** "128K context" beside a model's capabilities; nothing when unknown. */
export function ModelContextWindow({ tokens }: { tokens?: number }) {
  const { t } = useTranslation()
  if (!tokens) return null
  return (
    <span className="text-xs whitespace-nowrap text-fg-subtle tabular-nums">
      {t('common.modelPicker.context', {
        value: new Intl.NumberFormat(getCurrentLanguage(), {
          notation: 'compact',
          maximumFractionDigits: 0,
        }).format(tokens),
      })}
    </span>
  )
}

export function modelOptions(
  providers: MyLLMProvider,
  types?: readonly string[],
  mode?: LLMValueMode,
) {
  const groups = Object.entries(providers).map(([provider, data]) => ({
    label: <ModelProviderGroupLabel provider={provider} />,
    options: data.llm
      .filter((model) => !types || types.includes(model.type))
      .map((model) => ({
        ...modelSelectOption(model, provider, mode),
        disabled: !isLLMModelEnabled(model),
      })),
  }))
  return {
    knownOptions: groups.flatMap((group) => group.options),
    options: groups
      .map((group) => ({
        ...group,
        options: [
          ...new Map(
            group.options
              .filter((option) => !option.disabled)
              .map((option) => [option.value, option]),
          ).values(),
        ],
      }))
      .filter((group) => group.options.length),
  }
}

/** TEI is selected by its configured name, outside the registered ID inventory. */
export function embeddingOptions(providers: MyLLMProvider, builtin?: string) {
  if (!builtin) return modelOptions(providers, ['embedding'])
  return modelOptions(
    {
      ...providers,
      Builtin: {
        tags: providers.Builtin?.tags ?? '',
        llm: [
          ...(providers.Builtin?.llm ?? []),
          {
            name: builtin,
            type: 'embedding',
            instance_name: 'default',
            used_token: 0,
            reference: builtin + '@Builtin',
          },
        ],
      },
    },
    ['embedding'],
  )
}

/** Keep readable/searchable presentation separate from the persisted model reference. */
export function modelSelectOption(
  model: MyLLMModel,
  provider: string,
  mode?: LLMValueMode,
): ModelOption & { label: string } {
  const instanceAlias = legacyInstanceAlias(model, provider)
  return {
    label: getLLMModelLabel(model),
    value: getLLMModelValue(model, provider, mode),
    capabilities: {
      provider,
      tools: model.is_tools,
      vision:
        model.type === 'image2text' ||
        !!model.model_types?.includes('image2text'),
      tokens: model.max_tokens,
    },
    aliases: [
      model.name,
      `${model.name}@${provider}`,
      ...(instanceAlias ? [instanceAlias] : []),
      ...(model.id === undefined ? [] : [String(model.id)]),
    ],
    icon: <ProviderIcon provider={provider} className="size-5" size={20} />,
    description: (
      <span className="flex flex-wrap items-center gap-x-space-sm gap-y-space-2xs">
        <ModelCapabilities
          types={model.model_types ?? [model.type]}
          tools={model.is_tools}
        />
        <ModelContextWindow tokens={model.max_tokens} />
      </span>
    ),
    keywords: [
      model.name,
      provider,
      model.instance_name ?? '',
      ...(model.model_types ?? [model.type]),
    ],
  }
}
