import { useState } from 'react'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import { SettingRow, SettingSection } from '@/components/patterns/setting-row'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { cn } from '@/lib/utils'
import { SETTINGS_CARD } from '@/pages/settings/components/settings-card'
import { setAppearance, type CustomSchemeSeed } from '@/themes'
import { CUSTOM_SEED_LIMITS } from '@/themes/color-schemes'
import { hexToRgb, oklchToRgb, rgbToHex, rgbToOklch } from '@/themes/oklch'

/** The brand color as people pick it: the accent hue and chroma at mid lightness. */
const brandHex = (seed: CustomSchemeSeed) =>
  rgbToHex(oklchToRgb(0.6, seed.accentChroma, seed.accentHue))

const [MIN_CHROMA, MAX_CHROMA] = CUSTOM_SEED_LIMITS.accentChroma
const [, MAX_TINT] = CUSTOM_SEED_LIMITS.neutralChroma

/**
 * Seed controls of the brand scheme. Sliders preview locally and apply on
 * release, since every change regenerates the whole palette.
 */
export function BrandSchemeSection({ seed }: { seed: CustomSchemeSeed }) {
  const { t } = useTypedTranslation('appearance')
  // Only hold the drag in progress. Committed values come from the seed so a
  // keyboard adjustment can update the palette without remounting the thumb.
  const [chroma, setChroma] = useState<number>()
  const [tint, setTint] = useState<number>()
  const update = (patch: Partial<CustomSchemeSeed>) =>
    setAppearance({ custom: { ...seed, ...patch } })
  const hex = brandHex(seed)
  return (
    <SettingSection
      className={cn('mt-space-lg', SETTINGS_CARD)}
      title={t('brand.title')}
      description={t('brand.description')}
    >
      <SettingRow
        label={t('brand.color')}
        description={t('brand.colorDescription')}
        htmlFor="appearance-brand-color"
      >
        <div className="flex items-center gap-space-sm">
          <Input
            id="appearance-brand-color"
            type="color"
            className="h-[var(--control-height)] w-14 cursor-pointer p-space-2xs"
            value={hex}
            onChange={(event) => {
              const { h, c } = rgbToOklch(hexToRgb(event.target.value))
              const accentChroma = Math.min(MAX_CHROMA, Math.max(MIN_CHROMA, c))
              setChroma(undefined)
              update({ accentHue: Math.round(h) % 360, accentChroma })
            }}
          />
          <span className="font-mono text-xs text-fg-subtle uppercase">
            {hex}
          </span>
        </div>
      </SettingRow>
      <SettingRow label={t('brand.chroma')}>
        <Slider
          aria-label={t('brand.chroma')}
          className="w-48 max-w-full"
          min={MIN_CHROMA}
          max={MAX_CHROMA}
          step={0.005}
          value={[chroma ?? seed.accentChroma]}
          onValueChange={([value]) => setChroma(value)}
          onValueCommit={([value]) => {
            setChroma(undefined)
            update({ accentChroma: value })
          }}
        />
      </SettingRow>
      <SettingRow
        label={t('brand.neutral')}
        description={t('brand.neutralDescription')}
      >
        <Slider
          aria-label={t('brand.neutral')}
          className="w-48 max-w-full"
          min={0}
          max={MAX_TINT}
          step={0.001}
          value={[tint ?? seed.neutralChroma]}
          onValueChange={([value]) => setTint(value)}
          onValueCommit={([value]) => {
            setTint(undefined)
            update({ neutralChroma: value })
          }}
        />
      </SettingRow>
    </SettingSection>
  )
}
