// `zod/mini`: the Agent page and the shared agent read these settings before
// they can show anything, and need no more of zod than this.
import * as z from 'zod/mini'
import { normalizeLocale } from '@/locales/locale-registry'

export const widgetSettingsGlobalKey = 'sys.widget_settings'

export const widgetSettingsSchema = z.object({
  embedType: z.catch(z.enum(['fullscreen', 'page', 'widget']), 'fullscreen'),
  theme: z.catch(z.enum(['light', 'dark']), 'light'),
  visibleAvatar: z.catch(z.boolean(), true),
  published: z.catch(z.boolean(), false),
  locale: z.catch(z.string(), ''),
  userId: z.catch(z.string(), ''),
  enableStreaming: z.catch(z.boolean(), false),
  muteWidget: z.catch(z.boolean(), false),
  startOpen: z.catch(z.boolean(), false),
  widgetTitle: z.catch(z.string(), ''),
  widgetSubtitle: z.catch(z.string(), ''),
  widgetFooterText: z.catch(z.string(), ''),
  widgetFooterLink: z.catch(z.string(), ''),
  widgetAccentColor: z.catch(z.string(), '#2563eb'),
  widgetBackgroundColor: z.catch(z.string(), '#ffffff'),
  widgetTextColor: z.catch(z.string(), '#111827'),
  widgetHeaderTextColor: z.catch(z.string(), '#ffffff'),
  widgetFooterTextColor: z.catch(z.string(), '#111827'),
})

export type WidgetSettings = z.infer<typeof widgetSettingsSchema>
export const defaultWidgetSettings = widgetSettingsSchema.parse({})

/** The page of the chat window and the text on it. */
export const widgetSurfaces = {
  light: {
    widgetBackgroundColor: defaultWidgetSettings.widgetBackgroundColor,
    widgetTextColor: defaultWidgetSettings.widgetTextColor,
  },
  dark: { widgetBackgroundColor: '#111827', widgetTextColor: '#f9fafb' },
}

/** Which of the two a widget wears, unless somebody picked the colors. */
export const widgetSurfaceOf = (settings: WidgetSettings) =>
  (['light', 'dark'] as const).find((name) => {
    const { widgetBackgroundColor, widgetTextColor } = widgetSurfaces[name]
    return (
      settings.widgetBackgroundColor === widgetBackgroundColor &&
      settings.widgetTextColor === widgetTextColor
    )
  })

/**
 * The theme does not touch the colors: the same choice has always made the
 * same code. Only a dark surface leaves with the theme it was offered for.
 */
export const chooseWidgetTheme = (
  settings: WidgetSettings,
  theme: WidgetSettings['theme'],
): Partial<WidgetSettings> => ({
  theme,
  ...(theme === 'light' &&
    widgetSurfaceOf(settings) === 'dark' &&
    widgetSurfaces.light),
})

export const widgetColorParams = {
  widgetAccentColor: 'widget_accent_color',
  widgetBackgroundColor: 'widget_background_color',
  widgetTextColor: 'widget_text_color',
  widgetHeaderTextColor: 'widget_header_text_color',
  widgetFooterTextColor: 'widget_footer_text_color',
} as const

export const widgetTextParams = {
  widgetTitle: 'widget_title',
  widgetSubtitle: 'widget_subtitle',
  widgetFooterText: 'widget_footer',
  widgetFooterLink: 'widget_footer_link',
} as const

export function normalizeHexColor(value: string, fallback: string) {
  const color = value.trim()
  return /^#([a-f\d]{3}|[a-f\d]{6})$/i.test(color) ? color : fallback
}

export function normalizeWidgetFooterLink(value: string) {
  const trimmed = value.trim()
  if (
    !trimmed ||
    Array.from(trimmed).some(
      (character) =>
        character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127,
    )
  )
    return ''
  const candidate = /^[a-z][a-z\d+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed.replace(/^\/\//, '')}`
  try {
    const url = new URL(candidate)
    return ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : ''
  } catch {
    return ''
  }
}

export function normalizeWidgetSettings(value: unknown): WidgetSettings {
  const settings = widgetSettingsSchema.parse(
    value && typeof value === 'object' && !Array.isArray(value) ? value : {},
  )
  for (const key of Object.keys(widgetColorParams) as Array<
    keyof typeof widgetColorParams
  >) {
    settings[key] = normalizeHexColor(settings[key], defaultWidgetSettings[key])
  }
  settings.locale = normalizeLocale(settings.locale) ?? ''
  settings.widgetFooterLink = normalizeWidgetFooterLink(
    settings.widgetFooterLink,
  )
  return settings
}

export function parseWidgetSettings(params: URLSearchParams) {
  return normalizeWidgetSettings({
    ...Object.fromEntries(
      Object.entries({ ...widgetTextParams, ...widgetColorParams }).map(
        ([key, param]) => [key, params.get(param) ?? undefined],
      ),
    ),
    muteWidget: params.get('muted') === 'true',
    startOpen: params.get('start_open') === 'true',
    enableStreaming: params.get('streaming') === 'true',
  })
}
