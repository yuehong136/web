import fs from 'node:fs'
import { execSync } from 'node:child_process'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { visualizer } from 'rollup-plugin-visualizer'
import { katexFonts } from './scripts/vite/katex-fonts.mjs'
import { propertyFallback } from './scripts/vite/property-fallback.mjs'
import { inlineScripts, slideCharts } from './scripts/vite/chart-builds.mjs'
import { grammarLiterals } from './scripts/vite/grammar-literals.mjs'
import { sharedChunkGroups } from './scripts/vite/shared-chunks.mjs'
import { createRendererNetworkPolicyReceipt } from './desktop/build/network-policy.mjs'
import {
  documentInputs,
  embeddedDocumentsPlugin,
} from './scripts/vite/embedded-documents.mjs'

const PROJECT_DIR = import.meta.dirname
const RENDERER_NETWORK_POLICY_RECEIPT = path.resolve(
  PROJECT_DIR,
  'desktop/.out/build/renderer/network-policy.json',
)

function rendererNetworkPolicyReceiptPlugin(
  environment: Record<string, string>,
  viteMode: string,
): Plugin {
  return {
    name: 'renderer-network-policy-receipt',
    buildStart() {
      fs.rmSync(RENDERER_NETWORK_POLICY_RECEIPT, { force: true })
    },
    closeBundle() {
      const receipt = createRendererNetworkPolicyReceipt(environment, {
        viteMode,
      })
      fs.mkdirSync(path.dirname(RENDERER_NETWORK_POLICY_RECEIPT), {
        recursive: true,
      })
      fs.writeFileSync(
        RENDERER_NETWORK_POLICY_RECEIPT,
        `${JSON.stringify(receipt, null, 2)}\n`,
        'utf8',
      )
    },
  }
}

function readPackageVersion(): string {
  try {
    const packageJson = JSON.parse(
      fs.readFileSync(path.resolve(PROJECT_DIR, 'package.json'), 'utf-8'),
    ) as { version?: string }
    return packageJson.version ?? '0.0.0'
  } catch {
    return '0.0.0'
  }
}

function readGitCommitSha(): string {
  try {
    return (
      execSync('git rev-parse --short HEAD', {
        cwd: PROJECT_DIR,
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .toString()
        .trim() || 'unknown'
    )
  } catch {
    return 'unknown'
  }
}

function monacoStaticAssetsPlugin(): Plugin {
  const sourceDir = path.resolve(
    PROJECT_DIR,
    'node_modules/monaco-editor/min/vs',
  )
  const outputDir = path.resolve(PROJECT_DIR, 'dist/vs')

  return {
    name: 'monaco-static-assets',
    configureServer(server) {
      server.middlewares.use('/vs', (req, res, next) => {
        const requestUrl = new URL(req.url || '/', 'http://localhost')
        const relativePath = decodeURIComponent(
          requestUrl.pathname.replace(/^\/+/, ''),
        )
        const filePath = path.resolve(sourceDir, relativePath)

        if (!filePath.startsWith(sourceDir)) {
          res.statusCode = 403
          res.end('Forbidden')
          return
        }

        if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
          next()
          return
        }

        const contentTypes: Record<string, string> = {
          '.css': 'text/css',
          '.html': 'text/html',
          '.js': 'application/javascript',
          '.json': 'application/json',
          '.ttf': 'font/ttf',
          '.wasm': 'application/wasm',
        }
        res.setHeader(
          'Content-Type',
          contentTypes[path.extname(filePath)] ?? 'application/octet-stream',
        )
        fs.createReadStream(filePath).pipe(res)
      })
    },
    closeBundle() {
      fs.rmSync(outputDir, { recursive: true, force: true })
      fs.mkdirSync(path.dirname(outputDir), { recursive: true })
      fs.cpSync(sourceDir, outputDir, { recursive: true })
    },
  }
}

/** React, the router and the packages they run on. */
// `queryOptions` comes along: one line that imports nothing, which every page
// with data asked for as a file of its own.
const FRAMEWORK_PACKAGES =
  /[\\/]node_modules[\\/](?:(?:react|react-dom|react-is|react-router|scheduler|use-sync-external-store)[\\/]|@tanstack[\\/]react-query[\\/]build[\\/]modern[\\/]queryOptions\.js$)/

const ICON_PACKAGE = /[\\/]node_modules[\\/]lucide-react[\\/]/

// Keep the primitives used on public routes independent of the heavier
// keyboard, positioning and focus-management code used in the workspace.
const BASE_RENDER =
  /[\\/]node_modules[\\/]@base-ui[\\/]react[\\/](?:avatar|use-render|tooltip[\\/]provider|merge-props)[\\/]/
const BASE_INTERACTIONS =
  /[\\/]node_modules[\\/]@base-ui[\\/](?:utils|react[\\/](?:internals|utils|floating-ui-react|direction-provider|dialog|toolbar|field))[\\/]/

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, PROJECT_DIR, '')
  const fallbackApiBase = env.VITE_API_BASE_URL || 'http://localhost:8000'
  const shouldAnalyze = env.VITE_ANALYZE === 'true' || mode === 'analyze'
  const appVersion = readPackageVersion()
  const appCommitSha = env.VITE_COMMIT_SHA || readGitCommitSha()
  // Vite lists the static dependencies of every lazy page, including modules
  // that had to load before the importer could run. Collect this build's actual
  // static edges so a new diagnostic panel does not repeat them on every route.
  const staticImports = new Map<string, readonly string[]>()
  const appBuildTime = new Date().toISOString()

  let adminTarget: string
  try {
    const apiUrl = new URL(fallbackApiBase)
    apiUrl.port = '8130'
    adminTarget = apiUrl.toString().replace(/\/$/, '')
  } catch {
    adminTarget = 'http://localhost:8130'
  }

  return {
    plugins: [
      rendererNetworkPolicyReceiptPlugin(env, mode),
      katexFonts(),
      inlineScripts(),
      slideCharts(),
      react(),
      tailwindcss(),
      propertyFallback(),
      monacoStaticAssetsPlugin(),
      embeddedDocumentsPlugin(),
      {
        // Reuse the tree-shakable Lodash modules already shipped by the diagram
        // renderer. Only rewrite app method imports and pptx-preview's named
        // ESM imports. CJS and other packages retain their own resolution.
        name: 'share-lodash-es-modules',
        apply: 'build',
        enforce: 'pre',
        resolveId(source, importer, options) {
          if (!importer || options.kind !== 'import-statement') return
          const appMethod =
            source.startsWith('lodash/') &&
            importer.startsWith(
              path.resolve(PROJECT_DIR, 'src').replaceAll('\\', '/') + '/',
            )
          const slides =
            source === 'lodash' &&
            importer.endsWith('/pptx-preview/dist/pptx-preview.es.js')
          if (appMethod || slides)
            return this.resolve(
              source.replace(/^lodash/, 'lodash-es'),
              importer,
              { skipSelf: true },
            )
        },
      },
      {
        name: 'deduplicate-static-preloads',
        apply: 'build',
        generateBundle(_, bundle) {
          staticImports.clear()
          for (const chunk of Object.values(bundle)) {
            if (chunk.type === 'chunk')
              staticImports.set(chunk.fileName, chunk.imports)
          }
        },
      },
      ...(shouldAnalyze
        ? [
            visualizer({
              filename: 'dist/stats.html',
              template: 'treemap',
              gzipSize: true,
              brotliSize: true,
            }) as unknown as Plugin,
          ]
        : []),
    ],

    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __APP_COMMIT_SHA__: JSON.stringify(appCommitSha),
      __APP_BUILD_TIME__: JSON.stringify(appBuildTime),
    },

    resolve: {
      alias: {
        '@': path.resolve(PROJECT_DIR, './src'),
      },
    },

    server: {
      port: 5173,
      // Agent worktrees live under .claude/; their edits must not reload the app.
      watch: { ignored: ['**/.claude/**'] },
      proxy: {
        // Reliable runs compare the origin of the page with the host asked.
        '/api/v2/runs': {
          target: fallbackApiBase,
          changeOrigin: false,
        },
        '/api': {
          target: fallbackApiBase,
          changeOrigin: true,
        },
        '/v1': {
          target: fallbackApiBase,
          changeOrigin: true,
        },
        '/admin-api': {
          target: adminTarget,
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/admin-api/, '/api/v1/admin'),
        },
      },
    },

    // ---------------------------------------------------------------------------
    // Dev: pre-bundle heavy deps for faster cold start
    // ---------------------------------------------------------------------------
    optimizeDeps: {
      // Experimental HTML and captured evidence have their own dependency roots.
      entries: [
        'index.html',
        'agent/share/index.html',
        'chats/widget/index.html',
      ],
      include: [
        'react',
        'react-dom',
        'react-router',
        'react-router/dom',
        'zustand',
        'immer',
        '@tanstack/react-query',
        'i18next',
        'react-i18next',
        'lodash',
        'clsx',
        'tailwind-merge',
        'class-variance-authority',
        'lucide-react',
        // The first code block starts a worker outside the HTML entry scan.
        // Discover its imports up front so Vite never reloads a live answer
        // to re-optimize Shiki. Individual grammars still load on demand.
        'shiki/core',
        'shiki/engine/javascript',
        'shiki/langs',
        // Transitive deps of react-pdf-highlighter (excluded below). They are
        // CJS or CJS-mixed packages that need esbuild's ESM interop wrapper
        // before the browser can do `import Draggable from 'react-draggable'`.
        // Without these explicit entries the chain
        // react-pdf-highlighter → react-rnd → react-draggable / re-resizable
        // would be served raw and fail with "does not provide an export named
        // 'default'".
        'react-rnd',
        'react-draggable',
        're-resizable',
      ],
      // react-pdf-highlighter@8.0.0-rc.0 vendors a copy of pdfjs-dist at
      // dist/node_modules/pdfjs-dist/ and reaches it via a relative dynamic
      // import (`await import("../../node_modules/pdfjs-dist/web/pdf_viewer.js")`).
      // Letting Vite pre-bundle the library reparents that relative path to
      // .vite/deps/, which resolves to the app's pdfjs-dist@4.x — that copy
      // ships `pdf_viewer.mjs` (not `.js`), so the import 404s and
      // PdfHighlighter.init throws before assigning `this.viewer`. Serving the
      // library unbundled keeps the vendored relative path intact. The reader
      // opens documents with the same pdfjs-dist the library imports; excluding
      // it too keeps that one copy, and no reload when the first PDF opens.
      exclude: ['react-pdf-highlighter', 'pdfjs-dist'],
    },

    // The syntax highlighter runs in a worker and loads each grammar when a
    // block needs it, which takes ES output (an IIFE cannot be code-split).
    // Its files sit beside the app's under js/, where the size budget counts
    // them.
    worker: {
      format: 'es',
      plugins: () => [grammarLiterals()],
      rolldownOptions: {
        output: {
          entryFileNames: 'js/workers/[name]-[hash].js',
          chunkFileNames: 'js/workers/chunks/[name]-[hash].js',
          assetFileNames: 'assets/[ext]/[name]-[hash].[ext]',
        },
      },
    },

    // ---------------------------------------------------------------------------
    // Production build
    // ---------------------------------------------------------------------------
    build: {
      manifest: true,
      modulePreload: {
        resolveDependencies(_, deps, { hostType, hostId }) {
          // Keep document preloads, styles and other lazy branches. Only the
          // transitive static imports of this exact JS host are already loaded.
          if (hostType !== 'js' || !staticImports.has(hostId)) return deps
          const loaded = new Set<string>([hostId])
          for (const file of loaded) {
            for (const dependency of staticImports.get(file) ?? [])
              loaded.add(dependency)
          }
          return deps.filter((file) => !loaded.has(file))
        },
      },
      // Match tsconfig target — modern syntax = smaller output
      target: 'es2023',
      // CSS follows the browserslist floor in package.json. Derived from
      // `target`, es2023 means Chrome 110, one release short of lab() and
      // oklch(), so every colour was written twice: a hex value plus an
      // `@supports (color: lab(...))` copy.
      cssTarget: ['chrome111', 'edge111', 'firefox128', 'safari16.4'],

      // 'hidden' = sourcemaps are generated but not referenced from bundles,
      // so they don't get served to the browser. Upload them to your error
      // tracker (Sentry/Datadog) and exclude .map files from public dist deploys.
      sourcemap: 'hidden',
      cssCodeSplit: true,
      reportCompressedSize: false,
      // @js-preview/excel is a lazy-loaded single-file previewer chunk. Keep the
      // warning limit above that known boundary while retaining warnings for
      // larger accidental entry/vendor chunks.
      chunkSizeWarningLimit: 1700,

      rolldownOptions: {
        // The application, plus a document each for the share page and the
        // chat widget, so an iframe loads its page without the workbench.
        input: documentInputs(PROJECT_DIR),
        treeshake: {
          // Shared components export through barrels. Marked free of
          // import-time effects, a barrel costs a page only what it uses;
          // otherwise one import of `@/components/patterns` keeps every
          // pattern and the libraries behind them. Style sheets still count.
          // (The same mark on all of `src` saved another 1 to 2% and was
          // left out: a future bare import would be dropped without notice.)
          moduleSideEffects: [
            {
              test: /[\\/]src[\\/]components[\\/](ui|patterns|page-templates)[\\/].*\.tsx?$/,
              sideEffects: false,
            },
          ],
        },
        output: {
          // Organized output paths
          entryFileNames: 'js/[name]-[hash].js',
          // Keep lazy chunks next to the entries, using the bundler's default
          // content hash for both. This avoids thousands of repeated path
          // segments without changing split points or preloading the editor.
          chunkFileNames: 'js/[hash].js',
          assetFileNames: 'assets/[ext]/[name]-[hash].[ext]',

          // Written by hand: the framework, which every document runs on and
          // which changes only on an upgrade, the icons, the Base UI layers,
          // lodash and the few sets of modules in `shared-chunks.mjs` that a
          // page loads together. Everything else is left to automatic
          // chunking, which gives a page exactly the code it imports.
          // Measured alternatives (2026-12-10, rolldown 1.3):
          // per-library groups made a page that needed one module of a
          // group download all of it (entry closure 624 KB against 269 KB);
          // a catch-all `entriesAware` group with a merge threshold loaded
          // 552 KB on the entry and produced chunk cycles; a `$initial` group
          // absorbed the entries themselves; inlining small common chunks
          // (`experimentalInlineCommonChunks`, 4 and 10 KiB) took a third to
          // a half of a page's files away and cost 5 to 12% more bytes plus
          // the wrapper run-time on every module: with a slow CPU and link
          // Agent was ready 0.5 s sooner, Home 0.5 s later, and every page
          // blocked the main thread longer; a group of the small modules many
          // pages share (up to 2 to 3 KB each, shared by 8 to 10 pages) drags
          // in everything they import (one chunk of 478 to 592 KB gzip, on
          // the entry). Check `npm run profile:routes` and
          // `npm run check:chunk-cycles` before adding a group.
          //
          // The general group holds the icons that six or more pages use.
          // Left alone, every shared icon becomes a file of about 0.2 KB: a
          // page asked for 27 to 77 of them, and files that small compress
          // badly (108 of them: 24.5 KB one by one, 7.1 KB together). With
          // the group (10 KB gzip) Home asks for 23 fewer files, Search 34,
          // Agent 63 and the shared agent page 50, and each of them loads
          // fewer bytes; whoever needs one of them, as the sign-in page does,
          // loads all, 6 KB more. A lower threshold makes the group larger (at
          // 2: 19 KB, 12 KB more on the sign-in page); `entriesAware` made 15
          // files and cost Home and Search 6 to 10 KB. An icon few pages use
          // stays with them. The icons import nothing but React, so the
          // group cannot close a chunk cycle.
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: FRAMEWORK_PACKAGES,
                priority: 10,
              },
              {
                name: 'icons',
                test: ICON_PACKAGE,
                minShareCount: 6,
              },
              // Reuse of individual controls across lazy Studio panels can split
              // one toolbar into a dozen tiny shared chunks. Claim the three
              // sets used together before applying the general sharing threshold.
              {
                name: 'shell-icons',
                test: /[\\/]lucide-react[\\/]dist[\\/]esm[\\/]icons[\\/](?:menu|square-pen|monitor|panel-left-open|panel-left-close|sun|moon|sun-moon)\.mjs$/,
                priority: 1,
              },
              {
                name: 'composer-icons',
                test: /[\\/]lucide-react[\\/]dist[\\/]esm[\\/]icons[\\/](?:lightbulb|notebook-pen|git-compare-arrows|scan-search|corner-down-right|minimize|arrow-up-left|share-2|brain-circuit)\.mjs$/,
                priority: 1,
              },
              {
                name: 'canvas-icons',
                test: /[\\/]lucide-react[\\/]dist[\\/]esm[\\/]icons[\\/](?:code|database-zap|languages|library-big|locate-fixed|text-cursor-input|pencil-line|chevrons-up-down|code-xml|flag|text-align-start|toggle-left|gallery-vertical-end|file-up)\.mjs$/,
                priority: 1,
              },
              // Rolldown groups include their dependencies. Render must claim
              // its helpers first, otherwise the login page also downloads the
              // interaction layer. Menus, lists and cards stay with their users.
              { name: 'base-render', test: BASE_RENDER, priority: 5 },
              { name: 'base-interactions', test: BASE_INTERACTIONS },
              // Below the groups above, which `document` would otherwise take
              // along with its dependencies.
              ...sharedChunkGroups(),
              // Claim isEqual and its helpers first. The drawing route needs
              // equality without the object utilities from the Agent editor.
              // Pool only modules shared by multiple lazy entries. Otherwise
              // each helper chain adds a request on the Agent cold path.
              {
                name: 'lodash-equal',
                test: /[\\/]node_modules[\\/]lodash-es[\\/]isEqual\.js$/,
                priority: 2,
              },
              {
                name: 'shared-lodash',
                test: /[\\/]node_modules[\\/]lodash-es[\\/]/,
                minShareCount: 3,
              },
            ],
          },
        },
      },
    },
  }
})
