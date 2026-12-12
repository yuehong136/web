import { ArrowUp, Check, Monitor, Moon, RotateCcw, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'
import { SettingsTemplate } from '@/components/page-templates/settings-template'
import { SettingRow, SettingSection } from '@/components/patterns/setting-row'
import { SETTINGS_CARD } from '@/pages/settings/components/settings-card'
import { cn } from '@/lib/utils'
import { PreferenceChoiceGroup } from '@/components/patterns/preference-choice-group'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { supportedLocales } from '@/locales/i18n'
import { useUIStore } from '@/stores/ui'
import {
  ACTION_STYLES,
  APPEARANCE_PRESETS,
  CONTRAST_LEVELS,
  DEFAULT_APPEARANCE,
  ScopedTheme,
  setAppearance,
  useAppearance,
  type AppearancePreset,
} from '@/themes'
import { AppearancePreview } from './appearance-preview'
import { BrandSchemeSection } from './brand-scheme-section'

// Keep the common reading choices together without changing stored scheme ids.
const featured: AppearancePreset[] = ['ink', 'pine', 'paperBlue']
const choices = [
  ...featured,
  ...APPEARANCE_PRESETS.filter((id) => !featured.includes(id)),
]

function PresetSwatch({ preset }: { preset: AppearancePreset }) {
  const { t } = useTranslation()
  return (
    <ScopedTheme as="span" preset={preset}>
      <span className="flex items-center justify-between gap-space-2xs border-b border-line-subtle bg-surface px-space-xs py-space-sm @md:px-space-base">
        <span className="flex items-center gap-space-2xs @md:gap-space-xs">
          <span className="[font-family:var(--font-reading)] text-base leading-none font-medium">
            {t('appearance.typeSample')}
          </span>
          <span className="inline-flex size-4 items-center justify-center rounded-radius-sm bg-citation-bg text-xs font-medium text-citation-fg">
            1
          </span>
        </span>
        <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-radius-full bg-action-bg text-action-fg">
          <ArrowUp className="size-icon-xs" aria-hidden />
        </span>
      </span>
    </ScopedTheme>
  )
}

export function AppearancePage() {
  const { t } = useTranslation()
  const appearance = useAppearance()
  const language = useUIStore((state) => state.language)
  const setLanguage = useUIStore((state) => state.setLanguage)
  const segmented = <T extends string>(
    label: string,
    value: T,
    options: readonly { value: T; label: string; icon?: ReactNode }[],
    onChange: (value: T) => void,
  ) => (
    <SegmentedControl
      aria-label={label}
      size="sm"
      className="flex-wrap [&>[role=radio]]:grow"
      value={value}
      onValueChange={onChange}
      options={options}
    />
  )
  return (
    <SettingsTemplate
      width="wide"
      description={
        <>
          {t('appearance.description')}
          <span className="ml-space-xs inline-flex items-center gap-space-2xs text-fg-subtle">
            <Check className="size-icon-xs" aria-hidden="true" />
            {t('appearance.saved')}
          </span>
        </>
      }
      actions={
        <Button
          variant="ghost"
          size="sm"
          aria-label={t('appearance.reset')}
          title={t('appearance.reset')}
          leftIcon={<RotateCcw className="size-icon-sm" aria-hidden />}
          onClick={() => setAppearance(DEFAULT_APPEARANCE)}
        >
          <span className="hidden sm:inline">{t('appearance.reset')}</span>
        </Button>
      }
    >
      <div className="@container">
        <SettingSection>
          <SettingRow className="border-t-0" label={t('appearance.mode')}>
            {segmented(
              t('appearance.mode'),
              appearance.mode,
              (
                [
                  ['system', Monitor],
                  ['light', Sun],
                  ['dark', Moon],
                ] as const
              ).map(([value, Icon]) => ({
                value,
                label: t(`appearance.modes.${value}`),
                icon: <Icon aria-hidden="true" />,
              })),
              (mode) => setAppearance({ mode }),
            )}
          </SettingRow>
        </SettingSection>
        <div className="mt-space-base grid items-start gap-space-lg @4xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <PreferenceChoiceGroup
            variant="swatch"
            className="grid-cols-3"
            label={t('appearance.preset')}
            description={t('appearance.presetDescription', {
              name: t(`appearance.presets.${appearance.preset}.name`),
              description: t(
                `appearance.presets.${appearance.preset}.description`,
              ),
            })}
            value={appearance.preset}
            choices={choices.map((preset) => ({
              value: preset,
              label: t(`appearance.presets.${preset}.name`),
              description: t(`appearance.presets.${preset}.description`),
              preview: <PresetSwatch preset={preset} />,
            }))}
            onChange={(preset) => setAppearance({ preset })}
          />
          <AppearancePreview preset={appearance.preset} />
        </div>
      </div>
      {appearance.preset === 'custom' && (
        <BrandSchemeSection seed={appearance.custom} />
      )}
      <SettingSection className={cn('mt-space-lg', SETTINGS_CARD)}>
        <SettingRow label={t('appearance.density')}>
          {segmented(
            t('appearance.density'),
            appearance.density,
            (['comfortable', 'compact'] as const).map((value) => ({
              value,
              label: t(`appearance.densities.${value}`),
            })),
            (density) => setAppearance({ density }),
          )}
        </SettingRow>
        <SettingRow label={t('appearance.textScale')}>
          {segmented(
            t('appearance.textScale'),
            String(appearance.textScale),
            [
              { value: '1', label: t('appearance.scales.standard') },
              { value: '1.125', label: t('appearance.scales.larger') },
              { value: '1.25', label: t('appearance.scales.largest') },
            ],
            (value) =>
              setAppearance({
                textScale:
                  value === '1.25' ? 1.25 : value === '1.125' ? 1.125 : 1,
              }),
          )}
        </SettingRow>
        <SettingRow
          label={t('appearance.motion')}
          description={t('appearance.motionDescription')}
        >
          {segmented(
            t('appearance.motion'),
            appearance.motion,
            (['system', 'reduced', 'full'] as const).map((value) => ({
              value,
              label: t(`appearance.motions.${value}`),
            })),
            (motion) => setAppearance({ motion }),
          )}
        </SettingRow>
        <SettingRow
          label={t('appearance.contrast')}
          description={t('appearance.contrastDescription')}
        >
          {segmented(
            t('appearance.contrast'),
            appearance.contrast,
            CONTRAST_LEVELS.map((value) => ({
              value,
              label: t(`appearance.contrasts.${value}`),
            })),
            (contrast) => setAppearance({ contrast }),
          )}
        </SettingRow>
        <SettingRow
          label={t('appearance.action')}
          description={t('appearance.actionDescription')}
        >
          {segmented(
            t('appearance.action'),
            appearance.action,
            ACTION_STYLES.map((value) => ({
              value,
              label: t(`appearance.actions.${value}`),
            })),
            (action) => setAppearance({ action }),
          )}
        </SettingRow>
        <SettingRow
          label={t('appearance.language')}
          description={t('appearance.languageDescription')}
        >
          {segmented(
            t('appearance.language'),
            language,
            supportedLocales.map((locale) => ({
              value: locale.code,
              label: locale.nativeLabel,
            })),
            setLanguage,
          )}
        </SettingRow>
      </SettingSection>
    </SettingsTemplate>
  )
}
