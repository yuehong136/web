import { useId } from 'react'
import {
  BookOpen,
  Check,
  ChartNoAxesColumn,
  MessageSquareText,
  Pipette,
  Scan,
} from 'lucide-react'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import {
  APPEARANCE_PRESETS,
  READING_STYLES,
  ScopedTheme,
  setAppearance,
  useAppearance,
  type AppearancePreset,
} from '@/themes'
import { PreferenceChoiceGroup } from '@/components/patterns/preference-choice-group'

const featured: AppearancePreset[] = ['ink', 'pine', 'paperBlue']
const palettes = [
  ...featured,
  ...APPEARANCE_PRESETS.filter((id) => !featured.includes(id)),
]
const icons = {
  modern: MessageSquareText,
  book: BookOpen,
  professional: ChartNoAxesColumn,
  focus: Scan,
}

export function PaletteChoices() {
  const name = useId()
  const { t } = useTypedTranslation('appearance')
  const { preset } = useAppearance()
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold text-fg">{t('preset')}</legend>
      <div className="mt-space-sm grid grid-cols-9 gap-space-2xs">
        {palettes.map((id) => {
          const label = t(`presets.${id}.name`)
          const selected = preset === id
          return (
            <label
              key={id}
              htmlFor={`${name}-input-${id}`}
              title={label}
              className="group relative flex min-h-10 min-w-0 cursor-pointer items-center justify-center"
            >
              {/* Input wraps its field, so the radio could not style its sibling swatch via peer. */}
              {/* eslint-disable-next-line no-restricted-syntax */}
              <input
                id={`${name}-input-${id}`}
                className="peer sr-only"
                type="radio"
                name={name}
                value={id}
                aria-labelledby={`${name}-${id}`}
                aria-describedby={`${name}-desc-${id}`}
                checked={selected}
                onChange={() => setAppearance({ preset: id })}
              />
              <span className="flex aspect-square w-full max-w-9 items-center justify-center rounded-full border-2 border-transparent p-0.5 group-hover:border-line-strong peer-checked:border-fg peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-line-focus">
                <ScopedTheme as="span" preset={id}>
                  <span
                    aria-hidden="true"
                    className="flex size-full items-center justify-center rounded-full bg-accent-solid text-accent-on-solid"
                  >
                    {selected ? (
                      <Check className="size-4" strokeWidth={3} />
                    ) : (
                      id === 'custom' && <Pipette className="size-4" />
                    )}
                  </span>
                </ScopedTheme>
              </span>
              <span id={`${name}-${id}`} className="sr-only">
                {label}
              </span>
              <span id={`${name}-desc-${id}`} className="sr-only">
                {t(`presets.${id}.description`)}
              </span>
            </label>
          )
        })}
      </div>
      <p className="mt-space-xs text-xs text-fg-muted" aria-live="polite">
        {t('presetDescription', {
          name: t(`presets.${preset}.name`),
          description: t(`presets.${preset}.description`),
        })}
      </p>
    </fieldset>
  )
}

export function ReadingChoices() {
  const { t } = useTypedTranslation('appearance')
  const { reading } = useAppearance()
  return (
    <PreferenceChoiceGroup
      label={t('reading')}
      value={reading}
      choices={READING_STYLES.map((value) => {
        const Icon = icons[value]
        return {
          value,
          icon: <Icon aria-hidden className="size-icon-md text-accent-fg" />,
          label: t(`styles.${value}.name`),
          description: t(`styles.${value}.sample`),
        }
      })}
      onChange={(value) => setAppearance({ reading: value })}
    />
  )
}
