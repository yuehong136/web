/**
 * The brand scheme. It is generated in the browser from the user's seed by the
 * same generator as the built-in schemes and installed like them, as a scheme
 * sheet (scheme-sheets.ts).
 */
import { customSchemeSeed, type CustomSchemeSeed } from './color-schemes'
import type { Mode } from './color-scales'
import { installedSchemeVersion, installSchemeSheet } from './scheme-sheets'
import { SCHEME_SHEET_VERSION } from './scheme-sheets.generated'
import { generateSchemeSheetCSS } from './theme-css-generator'
import { resolveTokens, seedTokens } from './theme-sets'
import type { DesignTokens } from './tokens'

export const CUSTOM_SCHEME = 'custom'

const seedKey = (seed: CustomSchemeSeed) =>
  `${seed.accentHue}/${seed.accentChroma}/${seed.neutralChroma}`

export function customSchemeCSS(seed: CustomSchemeSeed): string {
  return generateSchemeSheetCSS(CUSTOM_SCHEME, customSchemeSeed(seed))
}

const values = new Map<string, Record<Mode, DesignTokens>>()

/** Resolved values for canvas and chart consumers of the brand scheme. */
export function customTokenValues(
  seed: CustomSchemeSeed,
): Record<Mode, DesignTokens> {
  const key = seedKey(seed)
  let entry = values.get(key)
  if (!entry) {
    const scheme = customSchemeSeed(seed)
    entry = {
      light: resolveTokens(seedTokens(scheme, 'light')),
      dark: resolveTokens(seedTokens(scheme, 'dark')),
    }
    values.set(key, entry)
  }
  return entry
}

/**
 * Installs (or replaces) the brand scheme's sheet; a no-op where unsupported.
 * Nothing is generated when the sheet in place, from this session or from the
 * pre-paint cache, already holds this seed in the current generator's output.
 */
export function installCustomScheme(seed: CustomSchemeSeed): void {
  const version = `${SCHEME_SHEET_VERSION}:${seedKey(seed)}`
  if (installedSchemeVersion(CUSTOM_SCHEME) === version) return
  installSchemeSheet(CUSTOM_SCHEME, customSchemeCSS(seed), version)
}
