import { Boxes } from 'lucide-react'
import {
  BrandMark,
  logoSource,
  resolveProviderLogo,
  type ProviderLogoSource,
} from '@/components/ui/provider-icon'
import {
  LogoTile,
  ProviderLogo,
  logoIconSize,
  type ProviderLogoSize,
} from '@/components/patterns/provider-logo'
import { cn } from '@/lib/utils'
import { useIsDarkTheme } from '@/themes'
import { modelFamily } from './model-families'

export type ModelLogoChoice =
  | { kind: 'family'; brand: string; source: ProviderLogoSource }
  | { kind: 'name'; source: ProviderLogoSource }
  | { kind: 'provider'; provider: string }
  | { kind: 'none' }

/**
 * Whose logo a model shows, in the order LobeHub's ModelIcon and Cherry
 * Studio's getModelLogo pick it. The first spelling in a known model family
 * gives that family's mark. Without a family, a brand the app's provider
 * logos find in a spelling ("nvidia/embed-qa-4") draws it. Otherwise, and for
 * a family without a mark, the model shows the logo of its provider.
 */
export function chooseModelLogo(
  spellings: readonly string[],
  provider?: string,
  isDark = false,
): ModelLogoChoice {
  for (const spelling of spellings) {
    const family = modelFamily(spelling)
    if (!family) continue
    if (family.logo)
      return {
        kind: 'family',
        brand: family.brand,
        source: logoSource(family.logo),
      }
    return provider ? { kind: 'provider', provider } : { kind: 'none' }
  }
  for (const spelling of spellings) {
    const source = resolveProviderLogo(spelling, isDark)
    if (source) return { kind: 'name', source }
  }
  return provider ? { kind: 'provider', provider } : { kind: 'none' }
}

/** A model's logo on the neutral tile provider logos use. */
export function ModelLogo({
  spellings,
  provider,
  size = 'md',
  className,
}: {
  /** The model's name first, then its other spellings. */
  spellings: readonly string[]
  /** The provider the model comes from, for models no brand claims. */
  provider?: string
  size?: ProviderLogoSize
  className?: string
}) {
  const isDark = useIsDarkTheme()
  const choice = chooseModelLogo(spellings, provider, isDark)
  if (choice.kind === 'provider')
    return (
      <ProviderLogo
        provider={choice.provider}
        size={size}
        className={className}
      />
    )
  const icon = logoIconSize(size)
  return (
    <LogoTile size={size} className={className}>
      {choice.kind === 'none' ? (
        <Boxes aria-hidden className={cn(icon.className, 'text-fg-muted')} />
      ) : (
        <BrandMark
          source={choice.source}
          // The name beside the logo says which model; a family names its maker.
          label={choice.kind === 'family' ? choice.brand : ''}
          className={icon.className}
          size={icon.px}
        />
      )}
    </LogoTile>
  )
}
