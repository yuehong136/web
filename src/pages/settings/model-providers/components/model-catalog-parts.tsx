import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import {
  MODEL_CAPABILITY_ICONS,
  modelCapabilityKind,
} from '@/components/models/model-capabilities'
import { formatTokenCount } from '@/components/models/token-count'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { getCurrentLanguage } from '@/locales/i18n'

// Providers whose logos a row stacks before the rest are only counted.
const STACKED_PROVIDERS = 4

/** A capability's name in the interface language; unknown ones keep their own. */
export function useCapabilityName() {
  const { t } = useTranslation()
  return useCallback(
    (capability: string) => {
      const kind = modelCapabilityKind(capability)
      return kind ? t(`common.modelPicker.capabilities.${kind}`) : capability
    },
    [t],
  )
}

/**
 * Capabilities as icons named on hover, as LobeHub's ModelInfoTags and Cherry
 * Studio's model tags show them. Capabilities without an icon show their name.
 */
export function CapabilityIcons({
  capabilities,
  compact = false,
}: {
  capabilities: readonly string[]
  compact?: boolean
}) {
  const name = useCapabilityName()
  return (
    <span className="flex flex-wrap items-center gap-space-2xs">
      {capabilities.map((capability) => {
        const kind = modelCapabilityKind(capability)
        const label = name(capability)
        if (!kind)
          return (
            <span
              key={capability}
              className="inline-flex h-5 items-center rounded-radius-sm bg-fill-muted px-space-xs text-xs text-fg-muted"
            >
              {label}
            </span>
          )
        const Icon = MODEL_CAPABILITY_ICONS[kind]
        return (
          <Tooltip key={capability} content={label} asChild>
            <span
              className={cn(
                'inline-flex shrink-0 items-center justify-center rounded-radius-sm bg-fill-muted text-fg-muted',
                compact ? 'size-5' : 'size-5.5',
              )}
            >
              <Icon
                aria-hidden
                strokeWidth={1.75}
                className={compact ? 'size-3' : 'size-3.5'}
              />
              <span className="sr-only">{label}</span>
            </span>
          </Tooltip>
        )
      })}
    </span>
  )
}

/** A context window written "128K" or "1M", with the whole count on hover. */
export function ContextSize({
  tokens,
  plain = false,
}: {
  tokens: number
  plain?: boolean
}) {
  const { t } = useTranslation()
  const whole = t('settings.models.modelCatalog.contextValue', {
    value: new Intl.NumberFormat(getCurrentLanguage()).format(tokens),
  })
  return (
    <Tooltip content={whole} asChild>
      <span
        className={cn(
          'font-mono text-xs tabular-nums',
          plain
            ? 'text-fg'
            : 'inline-flex h-5.5 min-w-10 shrink-0 items-center justify-center rounded-radius-sm bg-fill-muted px-space-xs text-fg-muted',
        )}
      >
        <span aria-hidden>{formatTokenCount(tokens)}</span>
        <span className="sr-only">{whole}</span>
      </span>
    </Tooltip>
  )
}

/**
 * The providers offering a model: a few logos stacked, as LobeHub's model
 * cards stack them, then the provider's name or how many there are. Every
 * name shows on hover.
 */
export function ProviderStack({ names }: { names: readonly string[] }) {
  const { t } = useTranslation()
  return (
    <Tooltip
      content={<span className="whitespace-pre-line">{names.join('\n')}</span>}
      asChild
    >
      <span className="mt-space-2xs flex w-fit items-center gap-space-xs text-xs font-normal text-fg-muted">
        <span aria-hidden className="flex">
          {names.slice(0, STACKED_PROVIDERS).map((name, index) => (
            <span
              key={name}
              className={cn(
                'flex rounded-radius-sm ring-2 ring-overlay',
                index > 0 && '-ml-1',
              )}
            >
              <ProviderLogo provider={name} size="xs" />
            </span>
          ))}
        </span>
        {names.length === 1 ? (
          <span>{names[0]}</span>
        ) : (
          <>
            <span>
              {t('settings.models.modelCatalog.providerCount', {
                count: names.length,
              })}
            </span>
            <span className="sr-only">{names.join(', ')}</span>
          </>
        )}
      </span>
    </Tooltip>
  )
}
