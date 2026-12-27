import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ShareSettingSwitch } from './share-setting-switch'
import {
  defaultWidgetSettings,
  normalizeHexColor,
  widgetColorParams,
  widgetTextParams,
  type WidgetSettings,
} from './widget-settings'

/** A color input knows only the long form. */
const long = (color: string) =>
  color.length === 4 ? color.replace(/[^#]/g, '$&$&') : color

/** What a brand changes once: names, footer and colors of the widget. */
export function WidgetCustomization({
  settings,
  onChange,
}: {
  settings: WidgetSettings
  onChange: (changed: Partial<WidgetSettings>) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-space-base">
      {Object.keys(widgetTextParams).map((key) => {
        const name = key as keyof typeof widgetTextParams
        return (
          <div key={name} className="space-y-space-xs">
            <Label htmlFor={name}>{t(`agent.shareEmbed.${name}`)}</Label>
            <Input
              id={name}
              value={settings[name]}
              inputMode={name === 'widgetFooterLink' ? 'url' : undefined}
              onChange={(event) => onChange({ [name]: event.target.value })}
            />
          </div>
        )
      })}
      {Object.keys(widgetColorParams).map((key) => {
        const name = key as keyof typeof widgetColorParams
        const label = t(`agent.shareEmbed.${name}`)
        return (
          <div key={name} className="share-option">
            <Label htmlFor={name}>{label}</Label>
            <span className="flex w-36 shrink-0 gap-space-xs">
              <Input
                type="color"
                aria-label={t('agent.shareEmbed.pickColor', { name: label })}
                className="h-8 w-9 shrink-0 cursor-pointer p-space-2xs"
                value={long(
                  normalizeHexColor(
                    settings[name],
                    defaultWidgetSettings[name],
                  ),
                )}
                onChange={(event) => onChange({ [name]: event.target.value })}
              />
              <Input
                id={name}
                value={settings[name]}
                className="h-8"
                spellCheck={false}
                onChange={(event) => onChange({ [name]: event.target.value })}
              />
            </span>
          </div>
        )
      })}
      <ShareSettingSwitch
        id="agent-widget-muted"
        label={t('agent.shareEmbed.muteWidget')}
        description={t('agent.shareEmbed.muteWidgetDescription')}
        checked={settings.muteWidget}
        onCheckedChange={(muteWidget) => onChange({ muteWidget })}
      />
    </div>
  )
}
