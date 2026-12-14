import {
  ACTION_STYLES,
  COLOR_SCHEMES,
  CONTRAST_LEVELS,
  DEFAULT_CUSTOM_SEED,
  normalizeCustomSeed,
  type ActionStyle,
  type ColorScheme,
  type ContrastLevel,
  type CustomSchemeSeed,
} from './color-schemes'
import { installCustomScheme } from './custom-scheme'
import {
  cacheSchemeForNextVisit,
  ensureSchemeSheet,
  schemeSheetReady,
} from './scheme-sheets'

/** Persisted appearance preferences. Each dimension changes independently. */
export const Theme = {
  LIGHT: 'light',
  DARK: 'dark',
  SYSTEM: 'system',
} as const
export type Theme = (typeof Theme)[keyof typeof Theme]
export type ResolvedTheme = 'light' | 'dark'
/** The generated schemes plus the brand scheme built from `custom`. */
export const APPEARANCE_PRESETS = [...COLOR_SCHEMES, 'custom'] as const
export type AppearancePreset = ColorScheme | 'custom'
export { ACTION_STYLES, CONTRAST_LEVELS, DEFAULT_CUSTOM_SEED }
export type { ActionStyle, ContrastLevel, CustomSchemeSeed }
/** Schemes before 2.0 map to their closest successor. */
const LEGACY_PRESETS: Readonly<Record<string, AppearancePreset>> = {
  studio: 'ink',
  graphite: 'ink',
  paper: 'clay',
  ocean: 'celadon',
}
export type AppearanceDensity = 'comfortable' | 'compact'
export type AppearanceTextScale = 1 | 1.125 | 1.25
/**
 * `system` follows the OS (Windows "animation effects", macOS "reduce
 * motion"); `reduced` always reduces; `full` always animates, for machines
 * where animations are switched off by policy.
 */
export type AppearanceMotion = 'system' | 'reduced' | 'full'
export const READING_STYLES = [
  'modern',
  'book',
  'professional',
  'focus',
] as const
export const READING_FONTS = ['auto', 'sans', 'serif', 'kai'] as const
export const LINE_SPACINGS = ['auto', 'tight', 'relaxed'] as const

export interface Appearance {
  reading: (typeof READING_STYLES)[number]
  readingFont: (typeof READING_FONTS)[number]
  lineSpacing: (typeof LINE_SPACINGS)[number]
  tableView: 'auto' | 'plain'
  preset: AppearancePreset
  mode: Theme
  density: AppearanceDensity
  textScale: AppearanceTextScale
  motion: AppearanceMotion
  contrast: ContrastLevel
  action: ActionStyle
  /** Seed of the brand scheme; used when `preset` is `custom`. */
  custom: CustomSchemeSeed
}
export interface ResolvedAppearance extends Appearance {
  resolvedMode: ResolvedTheme
  reducedMotion: boolean
}
export const APPEARANCE_STORAGE_KEY = 'appearance'
export const DEFAULT_APPEARANCE: Readonly<Appearance> = Object.freeze({
  reading: 'modern',
  readingFont: 'auto',
  lineSpacing: 'auto',
  tableView: 'auto',
  preset: 'ink',
  mode: 'system',
  density: 'comfortable',
  textScale: 1,
  motion: 'system',
  contrast: 'standard',
  action: 'scheme',
  custom: DEFAULT_CUSTOM_SEED,
})

function normalizePreset(value: unknown): AppearancePreset {
  if (APPEARANCE_PRESETS.includes(value as AppearancePreset))
    return value as AppearancePreset
  return (
    (typeof value === 'string' && LEGACY_PRESETS[value]) ||
    DEFAULT_APPEARANCE.preset
  )
}

export function normalizeAppearance(
  value: unknown,
  legacyTheme?: unknown,
): Appearance {
  const source =
    value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const mode = source.mode ?? legacyTheme
  const preset = normalizePreset(source.preset)
  // Only migrate stored Clay preferences. Switching palettes later preserves reading.
  const legacyBook = source.reading === undefined && preset === 'clay'
  return {
    preset,
    reading:
      READING_STYLES.find((id) => id === source.reading) ??
      (legacyBook ? 'book' : 'modern'),
    readingFont:
      READING_FONTS.find((id) => id === source.readingFont) ?? 'auto',
    lineSpacing:
      LINE_SPACINGS.find((id) => id === source.lineSpacing) ?? 'auto',
    tableView: source.tableView === 'plain' ? 'plain' : 'auto',
    mode: mode === 'light' || mode === 'dark' ? mode : 'system',
    density: source.density === 'compact' ? 'compact' : 'comfortable',
    textScale:
      source.textScale === 1.125 || source.textScale === 1.25
        ? source.textScale
        : 1,
    motion:
      source.motion === 'reduced' || source.motion === 'full'
        ? source.motion
        : 'system',
    contrast: source.contrast === 'high' ? 'high' : 'standard',
    action:
      source.action === 'ink' || source.action === 'accent'
        ? source.action
        : 'scheme',
    custom: normalizeCustomSeed(source.custom),
  }
}

/** Dimensions are primitives except the brand seed, which compares by value. */
function sameDimension(key: keyof Appearance, a: Appearance, b: Appearance) {
  return key === 'custom'
    ? JSON.stringify(a.custom) === JSON.stringify(b.custom)
    : a[key] === b[key]
}

function readStoredAppearance(): Appearance {
  try {
    const stored = localStorage.getItem(APPEARANCE_STORAGE_KEY)
    if (stored) {
      try {
        return normalizeAppearance(JSON.parse(stored))
      } catch {
        /* Read legacy preferences below. */
      }
    }
    const theme = localStorage.getItem('theme')
    if (theme === 'light' || theme === 'dark' || theme === 'system') {
      return normalizeAppearance(undefined, theme)
    }
    const legacy = localStorage.getItem('ui-storage')
    if (legacy) {
      return normalizeAppearance(undefined, JSON.parse(legacy)?.state?.theme)
    }
  } catch {
    /* Storage can be unavailable in embedded/private browsing contexts. */
  }
  return { ...DEFAULT_APPEARANCE }
}

const listeners = new Set<() => void>()
let appearance: Readonly<Appearance> | undefined
let resolved: Readonly<ResolvedAppearance> | undefined
let initializationCount = 0
let storageConnected = false
let colorMedia: MediaQueryList | undefined
let motionMedia: MediaQueryList | undefined
let removeColorListener: (() => void) | undefined
let removeMotionListener: (() => void) | undefined

function queryMedia(query: string): MediaQueryList | undefined {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
    ? window.matchMedia(query)
    : undefined
}

export function resolveAppearance(
  preferences: Readonly<Appearance>,
  systemDark = queryMedia('(prefers-color-scheme: dark)')?.matches ?? false,
  systemReducedMotion = queryMedia('(prefers-reduced-motion: reduce)')
    ?.matches ?? false,
): Readonly<ResolvedAppearance> {
  return Object.freeze({
    ...preferences,
    resolvedMode:
      preferences.mode === 'system'
        ? systemDark
          ? 'dark'
          : 'light'
        : preferences.mode,
    reducedMotion:
      preferences.motion === 'reduced' ||
      (preferences.motion === 'system' && systemReducedMotion),
  })
}

/** Stable references are required by useSyncExternalStore. */
export function getAppearance(): Readonly<Appearance> {
  appearance ??= Object.freeze(readStoredAppearance())
  return appearance
}
export function getResolvedAppearance(): Readonly<ResolvedAppearance> {
  resolved ??= resolveAppearance(getAppearance())
  return resolved
}

/**
 * The reduced-motion decision outside React (event handlers, scroll helpers):
 * the in-app setting or the system preference. Components use
 * useReducedMotionPreference so they also follow a ScopedTheme override.
 */
export function prefersReducedMotion(): boolean {
  return getResolvedAppearance().reducedMotion
}

function applyToDocument() {
  if (typeof document === 'undefined') return
  const current = getResolvedAppearance()
  const root = document.documentElement
  root.setAttribute('data-theme', current.resolvedMode)
  applyPreset(root, current)
  root.setAttribute('data-reading', current.reading)
  root.setAttribute('data-reading-font', current.readingFont)
  root.setAttribute('data-line-spacing', current.lineSpacing)
  root.setAttribute('data-table-view', current.tableView)
  root.setAttribute('data-density', current.density)
  root.setAttribute('data-text-scale', String(current.textScale))
  root.setAttribute('data-motion', current.reducedMotion ? 'reduced' : 'system')
  root.setAttribute('data-contrast', current.contrast)
  root.setAttribute('data-action', current.action)
}

/**
 * Shows the scheme once its sheet is installed. A built-in scheme other than
 * the default is fetched first; the root keeps the scheme it shows until then,
 * so a change of scheme never passes through the default one's colours.
 */
function applyPreset(root: HTMLElement, current: ResolvedAppearance) {
  const { preset } = current
  if (preset === 'custom') installCustomScheme(current.custom)
  const show = () => {
    if (getResolvedAppearance().preset !== preset) return
    root.setAttribute('data-preset', preset)
    cacheSchemeForNextVisit(preset)
  }
  if (schemeSheetReady(preset)) show()
  else if (!root.hasAttribute('data-preset'))
    root.setAttribute('data-preset', preset)
  // Also replaces a sheet that the pre-paint cache held from an older
  // release. If the fetch fails the default scheme's values show.
  void ensureSchemeSheet(preset).then(show, show)
}

/**
 * Settles when the first render can show the user's scheme: at once unless its
 * sheet has to be fetched (no pre-paint cache, as after clearing site data),
 * and then no later than `timeout`.
 */
export function whenSchemeReady(timeout = 1500): Promise<void> {
  const { preset } = getAppearance()
  if (schemeSheetReady(preset)) return Promise.resolve()
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, timeout)
    const done = () => {
      clearTimeout(timer)
      resolve()
    }
    void ensureSchemeSheet(preset).then(done, done)
  })
}

function publish(next: Readonly<Appearance>, persist: boolean) {
  const previous = getResolvedAppearance()
  const preferencesChanged = (
    Object.keys(DEFAULT_APPEARANCE) as (keyof Appearance)[]
  ).some((key) => !sameDimension(key, next, getAppearance()))
  if (preferencesChanged) appearance = Object.freeze({ ...next })
  const candidate = resolveAppearance(getAppearance())
  const changed =
    preferencesChanged ||
    previous.resolvedMode !== candidate.resolvedMode ||
    previous.reducedMotion !== candidate.reducedMotion
  if (changed) resolved = candidate
  if (persist) {
    try {
      localStorage.setItem(
        APPEARANCE_STORAGE_KEY,
        JSON.stringify(getAppearance()),
      )
      // Keep consumers of the historic key compatible until they migrate.
      if (next.mode === 'system') localStorage.removeItem('theme')
      else localStorage.setItem('theme', next.mode)
    } catch {
      /* Applying preferences must continue when storage is blocked. */
    }
  }
  syncSubscriptions()
  applyToDocument()
  if (changed) listeners.forEach((listener) => listener())
}

export function setAppearance(patch: Partial<Appearance>): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-changing-theme', '')
  }
  publish(normalizeAppearance({ ...getAppearance(), ...patch }), true)
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document.documentElement.removeAttribute('data-changing-theme'),
      ),
    )
  } else if (typeof document !== 'undefined') {
    document.documentElement.removeAttribute('data-changing-theme')
  }
}

function onSystemChange() {
  publish(getAppearance(), false)
}
function onStorage(event: StorageEvent) {
  if (
    event.key === null ||
    ['appearance', 'theme', 'ui-storage'].includes(event.key)
  ) {
    publish(readStoredAppearance(), false)
  }
}
function addMediaListener(media: MediaQueryList): () => void {
  media.addEventListener('change', onSystemChange)
  return () => media.removeEventListener('change', onSystemChange)
}
function syncSubscriptions() {
  if (typeof window === 'undefined') return
  const active = initializationCount > 0 || listeners.size > 0
  const current = getAppearance()
  if (active && !storageConnected) {
    window.addEventListener('storage', onStorage)
    storageConnected = true
  } else if (!active && storageConnected) {
    window.removeEventListener('storage', onStorage)
    storageConnected = false
  }
  if (active && current.mode === 'system') {
    colorMedia ??= queryMedia('(prefers-color-scheme: dark)')
    if (colorMedia && !removeColorListener)
      removeColorListener = addMediaListener(colorMedia)
  } else {
    removeColorListener?.()
    removeColorListener = undefined
    colorMedia = undefined
  }
  if (active && current.motion === 'system') {
    motionMedia ??= queryMedia('(prefers-reduced-motion: reduce)')
    if (motionMedia && !removeMotionListener)
      removeMotionListener = addMediaListener(motionMedia)
  } else {
    removeMotionListener?.()
    removeMotionListener = undefined
    motionMedia = undefined
  }
}

export function subscribeAppearance(listener: () => void): () => void {
  listeners.add(listener)
  syncSubscriptions()
  // The system may have changed while no consumer was mounted.
  publish(getAppearance(), false)
  return () => {
    listeners.delete(listener)
    syncSubscriptions()
  }
}

export function initTheme(): () => void {
  initializationCount += 1
  // The UI store can read the legacy mode, then migrate away its theme field
  // before React mounts. Keep that first snapshot authoritative on every mount.
  publish(getAppearance(), true)
  let active = true
  return () => {
    if (!active) return
    active = false
    initializationCount -= 1
    syncSubscriptions()
  }
}
export const initAppearance = initTheme
export const setTheme = (mode: Theme) => setAppearance({ mode })
export const getTheme = (): Theme => getAppearance().mode
export const getResolvedTheme = (): ResolvedTheme =>
  getResolvedAppearance().resolvedMode
export const subscribeTheme = subscribeAppearance
