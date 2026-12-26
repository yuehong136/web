import { useId, type ReactNode } from 'react'
import { ScopedTheme } from '@/themes'
import { contrast, hexToRgb } from '@/themes/oklch'
import {
  defaultWidgetSettings,
  normalizeWidgetSettings,
  type WidgetSettings,
} from './widget-settings'
import './widget-theme.css'

const { widgetHeaderTextColor: LIGHT, widgetTextColor: DARK } =
  defaultWidgetSettings

/**
 * The host picks the accent, and the color scheme knows nothing of it: a label
 * on it is light or dark, whichever reads better.
 */
function labelColorOn(accent: string) {
  const color = hexToRgb(
    accent.length === 4 ? accent.replace(/[^#]/g, '$&$&') : accent,
  )
  return contrast(color, hexToRgb(LIGHT)) >= contrast(color, hexToRgb(DARK))
    ? LIGHT
    : DARK
}

export function WidgetTheme({
  settings,
  theme,
  children,
}: {
  settings: WidgetSettings
  theme?: string
  children: ReactNode
}) {
  const colors = normalizeWidgetSettings(settings)
  const id = `widget-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  // Only validated hex colors enter this instance's scoped token stylesheet.
  const palette = `#${id} {
    --widget-accent: ${colors.widgetAccentColor};
    --widget-accent-text: ${labelColorOn(colors.widgetAccentColor)};
    --widget-background: ${colors.widgetBackgroundColor};
    --widget-text: ${colors.widgetTextColor};
    --widget-header-text: ${colors.widgetHeaderTextColor};
    --widget-footer-text: ${colors.widgetFooterTextColor};
  }`
  return (
    <ScopedTheme theme={theme}>
      <div id={id} className="agent-widget-theme contents">
        <style>{palette}</style>
        {children}
      </div>
    </ScopedTheme>
  )
}
