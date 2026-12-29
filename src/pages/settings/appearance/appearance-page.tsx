import { ChevronDown, Check, Monitor, Moon, RotateCcw, Sun } from 'lucide-react'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import type { ReactNode } from 'react'
import { SettingsTemplate } from '@/components/page-templates/settings-template'
import { SettingRow, SettingSection } from '@/components/patterns/setting-row'
import { SETTINGS_CARD } from '@/pages/settings/components/settings-card'
import { PaletteChoices, ReadingChoices } from './reading-choices'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Switch } from '@/components/ui/switch'
import { supportedLocales } from '@/locales/i18n'
import { useUIStore } from '@/stores/ui'
import {
  ACTION_STYLES,
  READING_FONTS,
  LINE_SPACINGS,
  CONTRAST_LEVELS,
  DEFAULT_APPEARANCE,
  setAppearance,
  useAppearance,
} from '@/themes'
import { AppearancePreview } from './appearance-preview'
import { BrandSchemeSection } from './brand-scheme-section'

export function AppearancePage() {
  const { t } = useTypedTranslation('appearance')
  const appearance = useAppearance()
  const language = useUIStore((state) => state.language)
  const setLanguage = useUIStore((state) => state.setLanguage)
  const composerShortcut = useUIStore((state) => state.composerShortcut)
  const setComposerShortcut = useUIStore((state) => state.setComposerShortcut)
  const segmented = <T extends string>(
    label: string,
    value: T,
    options: readonly { value: T; label: ReactNode; icon?: ReactNode }[],
    onChange: (value: T) => void,
  ) => (
    <SegmentedControl
      aria-label={label}
      size="sm"
      className="max-w-full flex-wrap [&>[role=radio]]:grow"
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
          {t('description')}
          <span className="ml-space-xs inline-flex items-center gap-space-2xs text-fg-subtle">
            <Check className="size-icon-xs" aria-hidden="true" />
            {t('saved')}
          </span>
        </>
      }
      actions={[
        {
          key: 'reset',
          label: t('reset'),
          icon: <RotateCcw aria-hidden />,
          variant: 'ghost',
          size: 'sm',
          onSelect: () => setAppearance(DEFAULT_APPEARANCE),
        },
      ]}
    >
      <div className="@container">
        <div className="grid items-start gap-space-lg @min-[49rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] @min-[49rem]:gap-space-xl">
          <div className="min-w-0 space-y-space-lg">
            <SettingSection>
              <SettingRow
                className="min-h-0 border-t-0 py-0 [&>div:first-child]:basis-auto"
                label={t('mode')}
              >
                {segmented(
                  t('mode'),
                  appearance.mode,
                  (
                    [
                      ['system', Monitor],
                      ['light', Sun],
                      ['dark', Moon],
                    ] as const
                  ).map(([value, Icon]) => ({
                    value,
                    label: t(`modes.${value}`),
                    icon: <Icon aria-hidden="true" />,
                  })),
                  (mode) => setAppearance({ mode }),
                )}
              </SettingRow>
            </SettingSection>

            <PaletteChoices />
            {appearance.preset === 'custom' && (
              <BrandSchemeSection seed={appearance.custom} />
            )}
            <ReadingChoices />
            <div className="space-y-space-sm">
              <div className="flex flex-wrap items-center justify-between gap-space-sm">
                <span className="text-sm font-semibold">
                  {t('readingFont')}
                </span>
                {segmented(
                  t('readingFont'),
                  appearance.readingFont,
                  READING_FONTS.map((value) => ({
                    value,
                    label: (
                      <span
                        data-reading-font={value}
                        className="[font-family:var(--font-reading)] text-sm"
                      >
                        {t(`fonts.${value}`)}
                      </span>
                    ),
                  })),
                  (readingFont) => setAppearance({ readingFont }),
                )}
              </div>
              <p className="text-xs text-fg-muted">{t('fontHint')}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-space-sm border-t border-line-subtle pt-space-md">
              <div className="min-w-0 flex-1 basis-36">
                <div className="text-sm font-semibold">{t('tableView')}</div>
                <p className="mt-space-xs text-xs text-fg-muted">
                  {t('tableHint')}
                </p>
              </div>
              {segmented(
                t('tableView'),
                appearance.tableView,
                (['auto', 'plain'] as const).map((value) => ({
                  value,
                  label: t(`tables.${value}`),
                })),
                (tableView) => setAppearance({ tableView }),
              )}
            </div>
            <details className="group/advanced border-t border-line-subtle">
              <summary className="flex cursor-pointer list-none items-center justify-between rounded-radius-sm py-space-md text-sm font-semibold focus-visible:outline-2 focus-visible:outline-line-focus">
                {t('advanced')}
                <ChevronDown
                  className="size-icon-md group-open/advanced:rotate-180"
                  aria-hidden
                />
              </summary>
              <SettingSection>
                <SettingRow label={t('lineSpacing')}>
                  {segmented(
                    t('lineSpacing'),
                    appearance.lineSpacing,
                    LINE_SPACINGS.map((value) => ({
                      value,
                      label: t(`spacing.${value}`),
                    })),
                    (lineSpacing) => setAppearance({ lineSpacing }),
                  )}
                </SettingRow>
                <SettingRow label={t('density')}>
                  {segmented(
                    t('density'),
                    appearance.density,
                    (['comfortable', 'compact'] as const).map((value) => ({
                      value,
                      label: t(`densities.${value}`),
                    })),
                    (density) => setAppearance({ density }),
                  )}
                </SettingRow>
                <SettingRow label={t('textScale')}>
                  {segmented(
                    t('textScale'),
                    String(appearance.textScale),
                    [
                      { value: '1', label: t('scales.standard') },
                      { value: '1.125', label: t('scales.larger') },
                      { value: '1.25', label: t('scales.largest') },
                    ],
                    (value) =>
                      setAppearance({
                        textScale:
                          value === '1.25'
                            ? 1.25
                            : value === '1.125'
                              ? 1.125
                              : 1,
                      }),
                  )}
                </SettingRow>
                <SettingRow
                  label={t('motion')}
                  description={t('motionDescription')}
                >
                  {segmented(
                    t('motion'),
                    appearance.motion,
                    (['system', 'reduced', 'full'] as const).map((value) => ({
                      value,
                      label: t(`motions.${value}`),
                    })),
                    (motion) => setAppearance({ motion }),
                  )}
                </SettingRow>
                <SettingRow
                  label={t('contrast')}
                  description={t('contrastDescription')}
                >
                  {segmented(
                    t('contrast'),
                    appearance.contrast,
                    CONTRAST_LEVELS.map((value) => ({
                      value,
                      label: t(`contrasts.${value}`),
                    })),
                    (contrast) => setAppearance({ contrast }),
                  )}
                </SettingRow>
                <SettingRow
                  label={t('action')}
                  description={t('actionDescription')}
                >
                  {segmented(
                    t('action'),
                    appearance.action,
                    ACTION_STYLES.map((value) => ({
                      value,
                      label: t(`actions.${value}`),
                    })),
                    (action) => setAppearance({ action }),
                  )}
                </SettingRow>
                <SettingRow
                  label={t('composerShortcut')}
                  description={t('composerShortcutDescription')}
                >
                  <Switch
                    checked={composerShortcut}
                    onCheckedChange={setComposerShortcut}
                    aria-label={t('composerShortcut')}
                  />
                </SettingRow>
              </SettingSection>
            </details>
          </div>
          <AppearancePreview language={language} />
        </div>
      </div>
      <SettingSection className={SETTINGS_CARD}>
        <SettingRow
          label={t('language')}
          description={t('languageDescription')}
        >
          {segmented(
            t('language'),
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
