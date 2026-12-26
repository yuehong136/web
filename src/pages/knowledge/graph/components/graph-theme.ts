import { getTokenValue, type ThemeMode } from '@/lib/design-tokens'
import type { AppearancePreset } from '@/themes'

export interface GraphTheme {
  accentColor: string
  borderColor: string
  edgeActiveColor: string
  edgeColor: string
  surfaceColor: string
  surfaceSubtleColor: string
  textColor: string
  textColorSub: string
  workspaceBorderColor: string
}

// 结构色按当前主题从单一来源的 typed JS 值取出（编译期类型安全,无 getComputedStyle）。
export function getGraphTheme(
  theme: ThemeMode,
  preset?: AppearancePreset,
): GraphTheme {
  const workspaceBorderColor = getTokenValue('line', theme, preset)

  return {
    accentColor: getTokenValue('accent-fg', theme, preset),
    borderColor: getTokenValue('line-subtle', theme, preset),
    edgeActiveColor: getTokenValue('fg-muted', theme, preset),
    edgeColor: workspaceBorderColor,
    surfaceColor: getTokenValue('surface', theme, preset),
    surfaceSubtleColor: getTokenValue('raised-hover', theme, preset),
    textColor: getTokenValue('fg', theme, preset),
    textColorSub: getTokenValue('fg-subtle', theme, preset),
    workspaceBorderColor,
  }
}
