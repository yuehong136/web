import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { COLOR_SCHEMES, DEFAULT_SCHEME } from '../color-schemes'

const LAZY_SCHEMES = COLOR_SCHEMES.filter((name) => name !== DEFAULT_SCHEME)
const schemeCSS = (scheme: string) =>
  `[data-preset='${scheme}'][data-theme='light'] { --color-fg: red; }`
const sheetText = (sheet: CSSStyleSheet) =>
  [...sheet.cssRules].map((rule) => rule.cssText).join('\n')
/** Serialised selectors may quote the attribute value either way. */
const schemeOf = (sheet: CSSStyleSheet) =>
  /data-preset=["'](\w+)["']/.exec(sheetText(sheet))?.[1]

type Sheets = typeof import('../scheme-sheets')
let sheets: Sheets
let version: string
/** How often each scheme's CSS was fetched. */
let fetched: Record<string, number>
/** Set to hold a scheme's CSS back until the test releases it. */
let gate: Promise<unknown> | undefined

function deferred() {
  let release!: () => void
  let fail!: (reason: unknown) => void
  const promise = new Promise<void>((resolve, reject) => {
    release = resolve
    fail = reject
  })
  return { promise, release, fail }
}

beforeEach(async () => {
  vi.resetModules()
  localStorage.clear()
  document.adoptedStyleSheets = []
  delete window.__appearanceSchemeSheet
  document.documentElement.removeAttribute('data-preset')
  fetched = {}
  gate = undefined
  for (const scheme of LAZY_SCHEMES)
    vi.doMock(`../schemes/${scheme}.css?inline`, async () => {
      fetched[scheme] = (fetched[scheme] ?? 0) + 1
      await gate
      return { default: schemeCSS(scheme) }
    })
  sheets = await import('../scheme-sheets')
  version = (await import('../scheme-sheets.generated')).SCHEME_SHEET_VERSION
})
afterEach(() => {
  for (const scheme of LAZY_SCHEMES)
    vi.doUnmock(`../schemes/${scheme}.css?inline`)
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('needs no sheet for the default scheme', async () => {
  expect(sheets.schemeSheetReady('ink')).toBe(true)
  await sheets.ensureSchemeSheet('ink')
  expect(document.adoptedStyleSheets).toHaveLength(0)
  expect(fetched).toEqual({})
})

it('fetches a built-in scheme once and installs it as a sheet', async () => {
  expect(sheets.schemeSheetReady('mist')).toBe(false)
  await Promise.all([
    sheets.ensureSchemeSheet('mist'),
    sheets.ensureSchemeSheet('mist'),
  ])
  await sheets.ensureSchemeSheet('mist')
  expect(fetched).toEqual({ mist: 1 })
  expect(sheets.schemeSheetReady('mist')).toBe(true)
  expect(sheets.installedSchemeVersion('mist')).toBe(version)
  expect(document.adoptedStyleSheets).toHaveLength(1)
  expect(schemeOf(document.adoptedStyleSheets[0])).toBe('mist')
})

it('keeps scheme sheets in a fixed order, after the sheets of others', async () => {
  const foreign = new CSSStyleSheet()
  document.adoptedStyleSheets = [foreign]
  await sheets.ensureSchemeSheet('clay')
  sheets.installSchemeSheet('custom', schemeCSS('custom'), 'seed')
  await sheets.ensureSchemeSheet('mist')
  expect(document.adoptedStyleSheets[0]).toBe(foreign)
  expect(document.adoptedStyleSheets.slice(1).map(schemeOf)).toEqual([
    'mist',
    'clay',
    'custom',
  ])
})

it('reuses the sheet the bootstrap installed and fetches nothing while it is current', async () => {
  const early = new CSSStyleSheet()
  early.replaceSync(schemeCSS('mist'))
  document.adoptedStyleSheets = [early]
  window.__appearanceSchemeSheet = { preset: 'mist', version, sheet: early }

  expect(sheets.schemeSheetReady('mist')).toBe(true)
  await sheets.ensureSchemeSheet('mist')
  expect(fetched).toEqual({})
  expect(document.adoptedStyleSheets).toEqual([early])
  // Nothing of our own to cache: the cache is where this sheet came from.
  localStorage.setItem(sheets.SCHEME_CSS_STORAGE_KEY, 'cached by the app')
  sheets.cacheSchemeForNextVisit('mist')
  expect(localStorage.getItem(sheets.SCHEME_CSS_STORAGE_KEY)).toBe(
    'cached by the app',
  )
})

it('restores the pre-paint cache when returning to the initial scheme', async () => {
  const sheet = new CSSStyleSheet()
  const css = schemeCSS('paperBlue')
  sheet.replaceSync(css)
  document.adoptedStyleSheets = [sheet]
  window.__appearanceSchemeSheet = { preset: 'paperBlue', version, css, sheet }

  await sheets.ensureSchemeSheet('paperBlue')
  const write = vi.spyOn(Storage.prototype, 'setItem')
  sheets.cacheSchemeForNextVisit('paperBlue')
  expect(write).not.toHaveBeenCalled()
  await sheets.ensureSchemeSheet('pine')
  sheets.cacheSchemeForNextVisit('pine')
  sheets.cacheSchemeForNextVisit('paperBlue')
  expect(
    JSON.parse(localStorage.getItem(sheets.SCHEME_CSS_STORAGE_KEY)!),
  ).toEqual({
    preset: 'paperBlue',
    version,
    css,
  })
  expect(fetched).toEqual({ pine: 1 })
})

it('replaces a bootstrap sheet cached from an older release, in place', async () => {
  const early = new CSSStyleSheet()
  early.replaceSync("[data-preset='mist'] { --color-fg: blue; }")
  document.adoptedStyleSheets = [early]
  window.__appearanceSchemeSheet = {
    preset: 'mist',
    version: 'older',
    sheet: early,
  }

  // Showable at once, from the older sheet.
  expect(sheets.schemeSheetReady('mist')).toBe(true)
  await sheets.ensureSchemeSheet('mist')
  expect(fetched).toEqual({ mist: 1 })
  expect(document.adoptedStyleSheets).toEqual([early])
  expect(sheetText(early)).toContain('red')
  expect(sheets.installedSchemeVersion('mist')).toBe(version)
})

it('caches the shown scheme for the next visit and drops the cache for the default one', async () => {
  localStorage.setItem('appearance-custom-css', 'bare brand css')
  await sheets.ensureSchemeSheet('clay')
  sheets.cacheSchemeForNextVisit('clay')
  expect(
    JSON.parse(localStorage.getItem(sheets.SCHEME_CSS_STORAGE_KEY)!),
  ).toEqual({ preset: 'clay', version, css: schemeCSS('clay') })
  expect(localStorage.getItem('appearance-custom-css')).toBeNull()

  const write = vi.spyOn(Storage.prototype, 'setItem')
  sheets.cacheSchemeForNextVisit('clay')
  expect(write).not.toHaveBeenCalled()

  sheets.cacheSchemeForNextVisit('ink')
  expect(localStorage.getItem(sheets.SCHEME_CSS_STORAGE_KEY)).toBeNull()
})

it('does not cache a scheme whose sheet is not installed', () => {
  sheets.cacheSchemeForNextVisit('iris')
  expect(localStorage.getItem(sheets.SCHEME_CSS_STORAGE_KEY)).toBeNull()
})

it('keeps applying the scheme when the cache cannot be written', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError')
  })
  await sheets.ensureSchemeSheet('amber')
  expect(() => sheets.cacheSchemeForNextVisit('amber')).not.toThrow()
  expect(sheets.schemeSheetReady('amber')).toBe(true)
})

it('loads every built-in scheme for a page that shows them side by side', async () => {
  await sheets.ensureAllSchemeSheets()
  expect(Object.keys(fetched).sort()).toEqual([...LAZY_SCHEMES].sort())
  expect(document.adoptedStyleSheets).toHaveLength(LAZY_SCHEMES.length)
})

it('is a no-op where style sheets cannot be constructed', async () => {
  vi.stubGlobal('CSSStyleSheet', undefined)
  expect(sheets.schemeSheetReady('mist')).toBe(true)
  await sheets.ensureSchemeSheet('mist')
  sheets.installSchemeSheet('custom', schemeCSS('custom'), 'seed')
  expect(fetched).toEqual({})
  expect(document.adoptedStyleSheets).toHaveLength(0)
})

it('keeps the scheme on screen until the next one is installed, then shows and caches it', async () => {
  const appearance = await import('../appearance')
  const stop = appearance.initTheme()
  expect(document.documentElement.dataset.preset).toBe('ink')

  const hold = deferred()
  gate = hold.promise
  appearance.setAppearance({ preset: 'clay' })
  // The preference changes at once; the document follows with the sheet.
  expect(appearance.getAppearance().preset).toBe('clay')
  expect(document.documentElement.dataset.preset).toBe('ink')

  hold.release()
  await vi.waitFor(() =>
    expect(document.documentElement.dataset.preset).toBe('clay'),
  )
  expect(
    JSON.parse(localStorage.getItem(sheets.SCHEME_CSS_STORAGE_KEY)!).preset,
  ).toBe('clay')

  // Installed now: going back and forth is immediate.
  appearance.setAppearance({ preset: 'ink' })
  expect(document.documentElement.dataset.preset).toBe('ink')
  expect(localStorage.getItem(sheets.SCHEME_CSS_STORAGE_KEY)).toBeNull()
  appearance.setAppearance({ preset: 'clay' })
  expect(document.documentElement.dataset.preset).toBe('clay')
  stop()
})

it('does not show a scheme the user has already moved on from', async () => {
  const appearance = await import('../appearance')
  const stop = appearance.initTheme()
  const hold = deferred()
  gate = hold.promise
  appearance.setAppearance({ preset: 'clay' })
  appearance.setAppearance({ preset: 'ink' })
  hold.release()
  await sheets.ensureSchemeSheet('clay')
  await Promise.resolve()
  expect(document.documentElement.dataset.preset).toBe('ink')
  expect(localStorage.getItem(sheets.SCHEME_CSS_STORAGE_KEY)).toBeNull()
  stop()
})

it('shows the scheme by name when its sheet cannot be fetched', async () => {
  const appearance = await import('../appearance')
  const stop = appearance.initTheme()
  const hold = deferred()
  gate = hold.promise
  appearance.setAppearance({ preset: 'iris' })
  hold.fail(new Error('offline'))
  // The default scheme's values stand in under the chosen scheme's name.
  await vi.waitFor(() =>
    expect(document.documentElement.dataset.preset).toBe('iris'),
  )
  expect(sheets.schemeSheetReady('iris')).toBe(false)
  stop()
})

it('lets the first render wait for a scheme that has to be fetched, but not for long', async () => {
  const appearance = await import('../appearance')
  // Nothing to wait for with the default scheme.
  let settled = false
  await appearance.whenSchemeReady().then(() => {
    settled = true
  })
  expect(settled).toBe(true)

  vi.resetModules()
  for (const scheme of LAZY_SCHEMES)
    vi.doMock(`../schemes/${scheme}.css?inline`, async () => {
      await gate
      return { default: schemeCSS(scheme) }
    })
  localStorage.setItem('appearance', JSON.stringify({ preset: 'mist' }))
  const fresh = await import('../appearance')
  const freshSheets = await import('../scheme-sheets')
  const hold = deferred()
  gate = hold.promise
  let ready = false
  void fresh.whenSchemeReady().then(() => {
    ready = true
  })
  await Promise.resolve()
  expect(ready).toBe(false)
  hold.release()
  await vi.waitFor(() => expect(ready).toBe(true))
  expect(freshSheets.schemeSheetReady('mist')).toBe(true)
})

it('stops waiting for a scheme that does not arrive', async () => {
  vi.useFakeTimers()
  localStorage.setItem('appearance', JSON.stringify({ preset: 'amber' }))
  const appearance = await import('../appearance')
  gate = new Promise(() => undefined)
  let ready = false
  void appearance.whenSchemeReady(1500).then(() => {
    ready = true
  })
  await vi.advanceTimersByTimeAsync(1499)
  expect(ready).toBe(false)
  await vi.advanceTimersByTimeAsync(1)
  expect(ready).toBe(true)
})
