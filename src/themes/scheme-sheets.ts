/**
 * Scheme style sheets. The default scheme is part of the main style sheet. Any
 * other scheme — built in, or the brand scheme generated from the user's seed —
 * is a constructable sheet, which strict CSP allows (no inline style element
 * or attribute). The CSS of a built-in scheme is a chunk of its own, fetched
 * when a page first shows that scheme.
 *
 * The CSS of the scheme the document shows is cached, so that
 * `public/theme-init.js` installs it before first paint; the app reuses that
 * sheet. Where a scheme's sheet is not installed yet, the default scheme's
 * values show through (see theme-css-generator.ts).
 */
import {
  COLOR_SCHEMES,
  DEFAULT_SCHEME,
  type ColorScheme,
} from './color-schemes'
import { SCHEME_SHEET_VERSION } from './scheme-sheets.generated'

/** Read by public/theme-init.js; keep the two in step. */
export const SCHEME_CSS_STORAGE_KEY = 'appearance-scheme-css'
/** The brand scheme's bare CSS, as earlier releases cached it. */
const LEGACY_CUSTOM_CSS_STORAGE_KEY = 'appearance-custom-css'

type LazyScheme = Exclude<ColorScheme, typeof DEFAULT_SCHEME>

const LOADERS: Record<LazyScheme, () => Promise<{ default: string }>> = {
  mist: () => import('./schemes/mist.css?inline'),
  celadon: () => import('./schemes/celadon.css?inline'),
  clay: () => import('./schemes/clay.css?inline'),
  iris: () => import('./schemes/iris.css?inline'),
  amber: () => import('./schemes/amber.css?inline'),
  pine: () => import('./schemes/pine.css?inline'),
  paperBlue: () => import('./schemes/paperBlue.css?inline'),
}
const isLazyScheme = (scheme: string): scheme is LazyScheme =>
  Object.hasOwn(LOADERS, scheme)

/** Later sheets win a tie, so the order is fixed rather than first come. */
const SHEET_ORDER: readonly string[] = [...COLOR_SCHEMES, 'custom']

interface SchemeSheet {
  sheet: CSSStyleSheet
  /** Which generator output the sheet holds; unknown for a legacy cache. */
  version: string | undefined
  /** Older pre-paint scripts provided only the constructed sheet. */
  css?: string
}

declare global {
  interface Window {
    /** The sheet the pre-paint bootstrap installed, so that it is reused. */
    __appearanceSchemeSheet?: SchemeSheet & {
      preset: string
    }
  }
}

const sheets = new Map<string, SchemeSheet>()
const loading = new Map<LazyScheme, Promise<void>>()
let bootstrapAdopted = false
let cached: string | undefined

function supported(): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof CSSStyleSheet !== 'undefined' &&
    'adoptedStyleSheets' in document &&
    'replaceSync' in CSSStyleSheet.prototype
  )
}

function installed(): Map<string, SchemeSheet> {
  if (!bootstrapAdopted) {
    bootstrapAdopted = true
    const early = window.__appearanceSchemeSheet
    if (early) {
      // Switching to another preset replaces the single cache entry. Keep the
      // original text too, so switching back can restore it without a fetch.
      sheets.set(early.preset, {
        sheet: early.sheet,
        version: early.version,
        css: early.css,
      })
      if (early.css && early.version)
        cached = `${early.preset}:${early.version}`
    }
  }
  return sheets
}

function adopt(): void {
  const own = new Set([...sheets.values()].map((entry) => entry.sheet))
  document.adoptedStyleSheets = [
    ...document.adoptedStyleSheets.filter((sheet) => !own.has(sheet)),
    ...SHEET_ORDER.flatMap((scheme) => sheets.get(scheme)?.sheet ?? []),
  ]
}

/** The version of `scheme`'s installed sheet, if it has one. */
export function installedSchemeVersion(scheme: string): string | undefined {
  return supported() ? installed().get(scheme)?.version : undefined
}

/**
 * Whether the document can show `scheme` now: its sheet is installed, of any
 * version. Always true where sheets cannot be constructed; the default
 * scheme's values apply there.
 */
export function schemeSheetReady(scheme: string): boolean {
  return scheme === DEFAULT_SCHEME || !supported() || installed().has(scheme)
}

/** Installs or replaces one scheme's sheet; a no-op where unsupported. */
export function installSchemeSheet(
  scheme: string,
  css: string,
  version: string,
): void {
  if (!supported()) return
  const entry = installed().get(scheme)
  if (entry) {
    entry.sheet.replaceSync(css)
    entry.version = version
    entry.css = css
    return
  }
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(css)
  sheets.set(scheme, { sheet, version, css })
  adopt()
}

/**
 * Settles once `scheme` has the current sheet: at once for the default scheme,
 * the brand scheme (see custom-scheme.ts) and a sheet already in place,
 * otherwise after fetching the scheme's CSS. Rejects when that fetch fails; a
 * later call tries again.
 */
export function ensureSchemeSheet(scheme: string): Promise<void> {
  if (
    !isLazyScheme(scheme) ||
    !supported() ||
    installed().get(scheme)?.version === SCHEME_SHEET_VERSION
  )
    return Promise.resolve()
  let pending = loading.get(scheme)
  if (!pending) {
    pending = LOADERS[scheme]()
      .then(({ default: css }) =>
        installSchemeSheet(scheme, css, SCHEME_SHEET_VERSION),
      )
      .finally(() => loading.delete(scheme))
    loading.set(scheme, pending)
  }
  return pending
}

/** Every built-in scheme at once, for a page that shows them side by side. */
export function ensureAllSchemeSheets(): Promise<unknown> {
  return Promise.allSettled(COLOR_SCHEMES.map(ensureSchemeSheet))
}

/**
 * Keeps the pre-paint cache on the scheme the document shows: that scheme's
 * CSS, or nothing for the default scheme.
 */
export function cacheSchemeForNextVisit(scheme: string): void {
  if (!supported()) return
  const entry = scheme === DEFAULT_SCHEME ? undefined : installed().get(scheme)
  // A sheet may still be loading or come from an older pre-paint script.
  if (scheme !== DEFAULT_SCHEME && !entry?.css) return
  const key = `${scheme}:${entry?.version ?? ''}`
  if (cached === key) return
  try {
    if (entry)
      localStorage.setItem(
        SCHEME_CSS_STORAGE_KEY,
        JSON.stringify({
          preset: scheme,
          version: entry.version,
          css: entry.css,
        }),
      )
    else localStorage.removeItem(SCHEME_CSS_STORAGE_KEY)
    localStorage.removeItem(LEGACY_CUSTOM_CSS_STORAGE_KEY)
    cached = key
  } catch {
    /* The scheme still applies; only the pre-paint cache is skipped. */
  }
}
