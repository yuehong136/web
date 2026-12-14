;(function initializeAppearance() {
  // Keep this small pre-paint reader aligned with themes/appearance.ts.
  // It is an external script so strict CSP does not need an inline-script exception.
  var preferences = {}
  var legacyTheme
  try {
    var saved = localStorage.getItem('appearance')
    if (saved) {
      try {
        preferences = JSON.parse(saved)
      } catch (_error) {
        saved = null
      }
    }
    if (!saved) {
      legacyTheme = localStorage.getItem('theme')
      if (['light', 'dark', 'system'].indexOf(legacyTheme) < 0) {
        var oldStore = localStorage.getItem('ui-storage')
        legacyTheme = oldStore && JSON.parse(oldStore).state.theme
      }
    }
  } catch (_error) {
    // Privacy restrictions and malformed old stores use safe defaults.
  }
  preferences =
    preferences && typeof preferences === 'object' ? preferences : {}
  var legacyPresets = {
    studio: 'ink',
    graphite: 'ink',
    paper: 'clay',
    ocean: 'celadon',
  }
  var presets = [
    'ink',
    'mist',
    'celadon',
    'clay',
    'iris',
    'amber',
    'pine',
    'paperBlue',
    'custom',
  ]
  var preset =
    presets.indexOf(preferences.preset) >= 0
      ? preferences.preset
      : legacyPresets[preferences.preset] || 'ink'
  var mode = preferences.mode == null ? legacyTheme : preferences.mode
  mode = mode === 'light' || mode === 'dark' ? mode : 'system'
  var density = preferences.density === 'compact' ? 'compact' : 'comfortable'
  var scale =
    preferences.textScale === 1.125 || preferences.textScale === 1.25
      ? preferences.textScale
      : 1
  var motion =
    preferences.motion === 'reduced' || preferences.motion === 'full'
      ? preferences.motion
      : 'system'
  var contrast = preferences.contrast === 'high' ? 'high' : 'standard'
  var action =
    preferences.action === 'ink' || preferences.action === 'accent'
      ? preferences.action
      : 'scheme'
  var pathname = window.location.pathname || ''
  if (
    pathname.indexOf('/agent/share') === 0 ||
    pathname.indexOf('/chats/widget') === 0
  ) {
    try {
      var urlTheme = new URLSearchParams(window.location.search).get('theme')
      if (urlTheme === 'light' || urlTheme === 'dark') mode = urlTheme
    } catch (_error) {
      /* Invalid URLs keep the resolved preference. */
    }
  }
  function matches(query) {
    return (
      typeof window.matchMedia === 'function' &&
      window.matchMedia(query).matches
    )
  }
  var resolvedMode =
    mode === 'system'
      ? matches('(prefers-color-scheme: dark)')
        ? 'dark'
        : 'light'
      : mode
  var reducedMotion =
    motion === 'reduced' ||
    (motion === 'system' && matches('(prefers-reduced-motion: reduce)'))
  var root = document.documentElement
  root.setAttribute('data-theme', resolvedMode)
  root.setAttribute('data-preset', preset)
  var reading = preferences.reading
  if (reading === undefined && preset === 'clay') reading = 'book'
  root.setAttribute(
    'data-reading',
    ['book', 'professional', 'focus'].includes(reading) ? reading : 'modern',
  )
  root.setAttribute(
    'data-reading-font',
    ['sans', 'serif', 'kai'].includes(preferences.readingFont)
      ? preferences.readingFont
      : 'auto',
  )
  root.setAttribute(
    'data-line-spacing',
    ['tight', 'relaxed'].includes(preferences.lineSpacing)
      ? preferences.lineSpacing
      : 'auto',
  )
  root.setAttribute(
    'data-table-view',
    preferences.tableView === 'plain' ? 'plain' : 'auto',
  )
  root.setAttribute('data-density', density)
  root.setAttribute('data-text-scale', String(scale))
  root.setAttribute('data-motion', reducedMotion ? 'reduced' : 'system')
  root.setAttribute('data-contrast', contrast)
  root.setAttribute('data-action', action)
  // A signed-in visit to the workbench shows index.html's static frame until
  // the app mounts. Sign-in, the pages served to other sites and Desktop
  // (which has its own frame) start from the plain canvas.
  try {
    var session = JSON.parse(localStorage.getItem('auth-storage') || 'null')
    var standalone =
      pathname.indexOf('/auth/') === 0 ||
      pathname.indexOf('/agent/share') === 0 ||
      pathname.indexOf('/chats/widget') === 0 ||
      /^\/agent\/[^/]+\/embed\/?$/.test(pathname)
    if (
      session &&
      session.state &&
      session.state.isAuthenticated === true &&
      !standalone &&
      window.location.protocol !== 'app:'
    ) {
      root.setAttribute('data-boot', 'workbench')
      var layout = JSON.parse(localStorage.getItem('ui-storage') || 'null')
      if (layout && layout.state && layout.state.sidebarCollapsed === true) {
        root.setAttribute('data-boot-panel', 'collapsed')
      }
    }
  } catch (_error) {
    /* Without storage the app starts from the plain canvas. */
  }
  // Only the default scheme is in the main style sheet. The app caches the CSS
  // of the scheme it shows (themes/scheme-sheets.ts); install it before first
  // paint through a constructable sheet the app later reuses. Without a cached
  // copy the default scheme's colours show until the app has fetched it.
  if (preset !== 'ink') {
    try {
      var cached = JSON.parse(
        localStorage.getItem('appearance-scheme-css') || 'null',
      )
      var current =
        cached && cached.preset === preset && typeof cached.css === 'string'
      // Releases before the per-scheme sheets cached the brand scheme bare.
      var schemeCSS = current
        ? cached.css
        : preset === 'custom'
          ? localStorage.getItem('appearance-custom-css')
          : null
      if (
        schemeCSS &&
        typeof CSSStyleSheet === 'function' &&
        'adoptedStyleSheets' in document
      ) {
        var sheet = new CSSStyleSheet()
        sheet.replaceSync(schemeCSS)
        document.adoptedStyleSheets = document.adoptedStyleSheets.concat(sheet)
        window.__appearanceSchemeSheet = {
          preset: preset,
          version:
            current && typeof cached.version === 'string'
              ? cached.version
              : undefined,
          sheet: sheet,
          css: schemeCSS,
        }
      }
    } catch (_error) {
      /* The app installs the scheme once it starts. */
    }
  }
})()
