import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import {
  APPEARANCE_PRESETS,
  DEFAULT_APPEARANCE,
  normalizeAppearance,
} from '../appearance'

const script = await readFile(
  new URL('../../../public/theme-init.js', import.meta.url),
  'utf8',
)
function bootstrap(
  storage: Record<string, string>,
  options: {
    denied?: boolean
    dark?: boolean
    reduced?: boolean
    path?: string
    search?: string
    protocol?: string
  } = {},
) {
  const attributes: Record<string, string> = {}
  runInNewContext(script, {
    window: {
      location: {
        pathname: options.path ?? '/settings/appearance',
        search: options.search ?? '',
        protocol: options.protocol ?? 'https:',
      },
      matchMedia: (query: string) => ({
        matches: query.includes('color-scheme')
          ? Boolean(options.dark)
          : Boolean(options.reduced),
      }),
    },
    document: {
      documentElement: {
        setAttribute: (key: string, value: string) => {
          attributes[key] = value
        },
      },
    },
    localStorage: {
      getItem: (key: string) => {
        if (options.denied) throw new Error('Storage denied')
        return storage[key] ?? null
      },
    },
    URLSearchParams,
  })
  return attributes
}

test('bootstrap applies all persisted dimensions before React without inline style or eval', () => {
  const dimensions = {
    mode: 'dark',
    preset: 'celadon',
    density: 'compact',
    reading: 'professional',
    readingFont: 'kai',
    lineSpacing: 'tight',
    tableView: 'plain',
    textScale: 1.25,
    motion: 'reduced',
    contrast: 'high',
    action: 'accent',
  }
  assert.deepEqual(bootstrap({ appearance: JSON.stringify(dimensions) }), {
    'data-theme': 'dark',
    'data-preset': 'celadon',
    'data-density': 'compact',
    'data-reading': 'professional',
    'data-reading-font': 'kai',
    'data-line-spacing': 'tight',
    'data-table-view': 'plain',
    'data-text-scale': '1.25',
    'data-motion': 'reduced',
    'data-contrast': 'high',
    'data-action': 'accent',
  })
  // Pre-2.0 presets map to their successors before the first paint.
  for (const [legacy, next] of [
    ['studio', 'ink'],
    ['graphite', 'ink'],
    ['paper', 'clay'],
    ['ocean', 'celadon'],
  ])
    assert.equal(
      bootstrap({ appearance: JSON.stringify({ preset: legacy }) })[
        'data-preset'
      ],
      next,
    )
  assert.doesNotMatch(script, /\.style\b|eval\(|new Function/)
})
test('bootstrap and runtime reject the same invalid dimensions', () => {
  const invalid = {
    mode: 'broken',
    preset: 'other',
    reading: 'other',
    readingFont: 'unknown',
    lineSpacing: 2,
    tableView: true,
    density: 'dense',
    textScale: '1.25',
    motion: 'always',
    contrast: 'max',
    action: 'brand',
  }
  const normalized = normalizeAppearance(invalid)
  const values = bootstrap({
    appearance: JSON.stringify(invalid),
    theme: 'dark',
  })
  assert.equal(values['data-theme'], 'light')
  assert.equal(values['data-preset'], normalized.preset)
  assert.equal(values['data-density'], normalized.density)
  assert.equal(values['data-text-scale'], String(normalized.textScale))
  assert.equal(values['data-contrast'], normalized.contrast)
  assert.equal(values['data-action'], normalized.action)
  assert.equal(values['data-reading'], normalized.reading)
  assert.equal(values['data-reading-font'], normalized.readingFont)
  assert.equal(values['data-line-spacing'], normalized.lineSpacing)
  assert.equal(values['data-table-view'], normalized.tableView)
})
test('bootstrap falls back through legacy keys and system preferences', () => {
  assert.equal(bootstrap({ theme: 'dark' })['data-theme'], 'dark')
  assert.equal(
    bootstrap({ 'ui-storage': JSON.stringify({ state: { theme: 'dark' } }) })[
      'data-theme'
    ],
    'dark',
  )
  assert.equal(
    bootstrap({ appearance: '{bad', theme: 'dark' })['data-theme'],
    'dark',
  )
  assert.equal(bootstrap({}, { dark: true })['data-theme'], 'dark')
  assert.equal(bootstrap({}, { reduced: true })['data-motion'], 'reduced')
})
test('full motion keeps animations on when the system reduces them', () => {
  const stored = (motion: string) => ({
    appearance: JSON.stringify({ motion }),
  })
  assert.equal(
    bootstrap(stored('full'), { reduced: true })['data-motion'],
    'system',
  )
  assert.equal(bootstrap(stored('reduced'))['data-motion'], 'reduced')
  assert.equal(normalizeAppearance({ motion: 'full' }).motion, 'full')
})
test('bootstrap remains usable with denied storage and explicit share/widget themes', () => {
  const values = bootstrap({}, { denied: true, dark: true })
  assert.equal(values['data-preset'], 'ink')
  assert.equal(values['data-theme'], 'dark')
  for (const path of ['/agent/share/demo', '/chats/widget']) {
    assert.equal(
      bootstrap(
        { appearance: JSON.stringify({ mode: 'dark' }) },
        { path, search: '?theme=light' },
      )['data-theme'],
      'light',
    )
  }
})

test('appearance restores browser-default root rem sizing before applying textScale once', async () => {
  const css = await readFile(
    new URL('../appearance.css', import.meta.url),
    'utf8',
  )
  assert.match(css, /html\[data-preset\]\s*\{\s*font-size:\s*100%;/)
  assert.match(css, /\[data-preset\]:not\(html\)/)
  assert.doesNotMatch(css, /(?:^|\n)html[^{}]*\{[^}]*font-size:[^;]*text-scale/)
})
function bootstrapSheets(storage: Record<string, string>) {
  class FakeSheet {
    css = ''
    replaceSync(css: string) {
      this.css = css
    }
  }
  const attributes: Record<string, string> = {}
  const document = {
    adoptedStyleSheets: [] as FakeSheet[],
    documentElement: {
      setAttribute: (key: string, value: string) => {
        attributes[key] = value
      },
    },
  }
  const window: {
    __appearanceSchemeSheet?: {
      preset: string
      version?: string
      sheet: FakeSheet
      css?: string
    }
    [key: string]: unknown
  } = {
    location: { pathname: '/', search: '' },
    matchMedia: () => ({ matches: false }),
  }
  runInNewContext(script, {
    window,
    document,
    localStorage: { getItem: (key: string) => storage[key] ?? null },
    URLSearchParams,
    CSSStyleSheet: FakeSheet,
  })
  return {
    attributes,
    sheets: document.adoptedStyleSheets,
    installed: window.__appearanceSchemeSheet,
  }
}
const cachedScheme = (preset: string, css: string, version = 'v1') =>
  JSON.stringify({ preset, version, css })

test('bootstrap installs the cached scheme before React through a constructable sheet', () => {
  for (const preset of APPEARANCE_PRESETS) {
    if (preset === DEFAULT_APPEARANCE.preset) continue
    assert.equal(normalizeAppearance({ preset }).preset, preset)
    const css = `[data-preset='${preset}'] { --color-fg: red; }`
    const { attributes, sheets, installed } = bootstrapSheets({
      appearance: JSON.stringify({ preset }),
      'appearance-scheme-css': cachedScheme(preset, css),
    })
    assert.equal(attributes['data-preset'], preset)
    assert.equal(sheets.length, 1)
    assert.equal(sheets[0].css, css)
    // The app reuses this sheet, and replaces it if the version is older.
    assert.equal(installed?.sheet, sheets[0])
    assert.equal(installed?.css, css)
    assert.equal(installed?.preset, preset)
    assert.equal(installed?.version, 'v1')
  }
})

test("bootstrap installs nothing for the default scheme or another scheme's cache", () => {
  const css = "[data-preset='mist'] { --color-fg: red; }"
  for (const preset of ['ink', 'clay']) {
    const { attributes, sheets, installed } = bootstrapSheets({
      appearance: JSON.stringify({ preset }),
      'appearance-scheme-css': cachedScheme('mist', css),
    })
    // The scheme is still named: the default one's values show until the app
    // has fetched its sheet.
    assert.equal(attributes['data-preset'], preset)
    assert.equal(sheets.length, 0)
    assert.equal(installed, undefined)
  }
  assert.equal(
    bootstrapSheets({
      appearance: JSON.stringify({ preset: 'mist' }),
      'appearance-scheme-css': '{broken',
    }).sheets.length,
    0,
  )
})

test('bootstrap still installs a brand scheme cached by an earlier release', () => {
  const css = "[data-preset='custom'] { --color-fg: red; }"
  const { sheets, installed } = bootstrapSheets({
    appearance: JSON.stringify({ preset: 'custom' }),
    'appearance-custom-css': css,
  })
  assert.equal(sheets[0]?.css, css)
  // No version: the app regenerates the sheet and moves the cache.
  assert.equal(installed?.version, undefined)
  // That cache was only ever the brand scheme's.
  assert.equal(
    bootstrapSheets({
      appearance: JSON.stringify({ preset: 'mist' }),
      'appearance-custom-css': css,
    }).sheets.length,
    0,
  )
})

test('bootstrap turns the static workbench frame on only for a signed-in workbench visit', () => {
  const signedIn = {
    'auth-storage': JSON.stringify({ state: { isAuthenticated: true } }),
  }
  const boot = (
    storage: Record<string, string>,
    options: Parameters<typeof bootstrap>[1] = {},
  ) => bootstrap(storage, { path: '/home', ...options })

  assert.equal(boot(signedIn)['data-boot'], 'workbench')
  assert.equal(boot(signedIn)['data-boot-panel'], undefined)
  assert.equal(boot({})['data-boot'], undefined)
  assert.equal(
    boot({
      'auth-storage': JSON.stringify({ state: { isAuthenticated: false } }),
    })['data-boot'],
    undefined,
  )
  for (const path of [
    '/auth/login',
    '/auth/register',
    '/agent/share',
    '/chats/widget',
    '/agent/a1/embed',
  ]) {
    assert.equal(boot(signedIn, { path })['data-boot'], undefined, path)
  }
  // The agent editor is a workbench page; only its embed page stands alone.
  assert.equal(boot(signedIn, { path: '/agent/a1' })['data-boot'], 'workbench')
  // Desktop has its own frame.
  assert.equal(boot(signedIn, { protocol: 'app:' })['data-boot'], undefined)
  // Unreadable or malformed storage starts from the plain canvas.
  assert.equal(boot(signedIn, { denied: true })['data-boot'], undefined)
  assert.equal(boot({ 'auth-storage': '{' })['data-boot'], undefined)

  const collapsed = {
    ...signedIn,
    'ui-storage': JSON.stringify({ state: { sidebarCollapsed: true } }),
  }
  assert.equal(boot(collapsed)['data-boot-panel'], 'collapsed')
})

test('preserves legacy Clay typography before paint and accepts an independent reading style', () => {
  for (const preset of ['clay', 'paper']) {
    const appearance = JSON.stringify({ preset })
    assert.equal(bootstrap({ appearance })['data-reading'], 'book')
    assert.equal(normalizeAppearance({ preset }).reading, 'book')
    assert.equal(
      bootstrap({ appearance: JSON.stringify({ preset, reading: 'modern' }) })[
        'data-reading'
      ],
      'modern',
    )
  }
})
