import fs from 'node:fs'
import { execSync } from 'node:child_process'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { visualizer } from 'rollup-plugin-visualizer'
import { createRendererNetworkPolicyReceipt } from './desktop/build/network-policy.mjs'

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

function normalizeModuleId(id: string): string {
  return id.replaceAll('\\', '/')
}

function isPackage(id: string, packageName: string): boolean {
  const normalized = normalizeModuleId(id)
  return (
    normalized.includes(`/node_modules/${packageName}/`) ||
    normalized.endsWith(`/node_modules/${packageName}`)
  )
}

function isPackagePrefix(id: string, packagePrefix: string): boolean {
  return normalizeModuleId(id).includes(`/node_modules/${packagePrefix}`)
}

function isAnyPackage(id: string, packageNames: string[]): boolean {
  return packageNames.some((packageName) => isPackage(id, packageName))
}

function isAnyPackagePrefix(id: string, packagePrefixes: string[]): boolean {
  return packagePrefixes.some((packagePrefix) =>
    isPackagePrefix(id, packagePrefix),
  )
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, PROJECT_DIR, '')
  const fallbackApiBase = env.VITE_API_BASE_URL || 'http://localhost:8000'
  const shouldAnalyze = env.VITE_ANALYZE === 'true' || mode === 'analyze'
  const appVersion = readPackageVersion()
  const appCommitSha = env.VITE_COMMIT_SHA || readGitCommitSha()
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
      react(),
      tailwindcss(),
      monacoStaticAssetsPlugin(),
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
      entries: ['index.html'],
      include: [
        'react',
        'react-dom',
        'react-router-dom',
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
      // library unbundled keeps the vendored relative path intact.
      exclude: ['react-pdf-highlighter'],
    },

    // The syntax highlighter runs in a worker and loads each grammar when a
    // block needs it, which takes ES output (an IIFE cannot be code-split).
    // Its files sit beside the app's under js/, where the size budget counts
    // them.
    worker: {
      format: 'es',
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
        output: {
          // Organized output paths
          entryFileNames: 'js/[name]-[hash].js',
          chunkFileNames: 'js/chunks/[name]-[hash].js',
          assetFileNames: 'assets/[ext]/[name]-[hash].[ext]',

          codeSplitting: {
            minSize: 20 * 1024,
            includeDependenciesRecursively: true,
            groups: [
              {
                name: 'document-images',
                priority: 110,
                test: (id: string) =>
                  /\/src\/(api\/document-images|hooks\/use-document-image|lib\/document-image-resources|components\/knowledge\/document-image)\.tsx?$/.test(
                    normalizeModuleId(id),
                  ) || isPackage(id, 'react-photo-view'),
              },
              {
                name: 'vendor-core',
                priority: 100,
                test: (id: string) =>
                  isAnyPackage(id, [
                    'react',
                    'react-dom',
                    'react-is',
                    'react-router',
                    'react-router-dom',
                    'scheduler',
                    'use-sync-external-store',
                  ]),
              },
              {
                // Answer Markdown, A2UI cards and their icons.
                name: 'vendor-x-render',
                priority: 95,
                test: (id: string) =>
                  isAnyPackage(id, [
                    '@ant-design/x-card',
                    '@ant-design/x-markdown',
                  ]) || isPackagePrefix(id, '@ant-design/'),
              },
              {
                name: 'vendor-markdown',
                priority: 90,
                entriesAware: true,
                // No maxSize: a part cut off by size imported the part it
                // was cut from, and unified's CommonJS helper was still
                // undefined when the Markdown editor's chunk ran, so the
                // Studio editor did not open. `check:chunk-cycles` guards it.
                test: (id: string) =>
                  isAnyPackage(id, [
                    '@uiw/react-md-editor',
                    'highlight.js',
                    'hastscript',
                    'html-url-attributes',
                    'inline-style-parser',
                    'lowlight',
                    'prismjs',
                    'property-information',
                    'react-property',
                    'rehype',
                    'space-separated-tokens',
                    'style-to-js',
                    'style-to-object',
                    'unified',
                    'vfile',
                    'zwitch',
                  ]) ||
                  isAnyPackagePrefix(id, [
                    'comma-separated-tokens',
                    'hast-',
                    'mdast-',
                    'micromark',
                    'rehype-',
                    'remark-',
                    'unist-',
                  ]),
              },
              {
                name: 'vendor-ui',
                priority: 80,
                test: (id: string) =>
                  isAnyPackage(id, [
                    'class-variance-authority',
                    'clsx',
                    'cmdk',
                    'embla-carousel',
                    'embla-carousel-react',
                    'sonner',
                    'tailwind-merge',
                  ]) || isPackagePrefix(id, '@radix-ui/'),
              },
              {
                name: 'vendor-state',
                priority: 70,
                test: (id: string) =>
                  isAnyPackage(id, [
                    '@hookform/resolvers',
                    'react-hook-form',
                    'zod',
                    'zustand',
                  ]) || isPackagePrefix(id, '@tanstack/'),
              },
              {
                // Small packages that G6 shares with recharts and the Markdown
                // editor. Left to the group below they are swept in as G6's
                // dependencies, and a page using only the other libraries then
                // downloads all of G6 (390 KB gzip) for a few kilobytes.
                name: 'vendor-shared',
                priority: 67,
                minSize: 0,
                test: (id: string) =>
                  isAnyPackage(id, ['@babel/runtime', 'eventemitter3']),
              },
              {
                name: 'vendor-graph-antv',
                priority: 66,
                // @antv/g6 pulls @antv/layout, which contains nested CommonJS
                // modules. Splitting this ecosystem by size can create browser
                // startup cycles where CommonJS module holders are still
                // undefined during ESM initialization.
                test: (id: string) => isPackagePrefix(id, '@antv/'),
              },
              {
                name: 'vendor-graph',
                priority: 65,
                entriesAware: true,
                maxSize: 1024 * 1024,
                test: (id: string) =>
                  isPackagePrefix(id, '@xyflow/') ||
                  isPackagePrefix(id, 'cytoscape'),
              },
              {
                name: 'vendor-editor',
                priority: 60,
                entriesAware: true,
                maxSize: 1024 * 1024,
                test: (id: string) =>
                  isPackage(id, 'monaco-editor') ||
                  isPackagePrefix(id, '@monaco-editor/') ||
                  isPackage(id, 'lexical') ||
                  isPackagePrefix(id, '@lexical/'),
              },
              {
                name: 'vendor-doc-preview',
                priority: 55,
                entriesAware: true,
                // No maxSize, for the same reason as vendor-markdown: the
                // slide preview was cut into parts that imported each other
                // and a base class was undefined when its subclass ran.
                test: (id: string) =>
                  isAnyPackage(id, [
                    '@js-preview/excel',
                    'docx-preview',
                    'mammoth',
                    'papaparse',
                    'pdfjs-dist',
                    'pptx-preview',
                    'react-draggable',
                    'react-pdf-highlighter',
                    'react-rnd',
                    're-resizable',
                  ]) || isPackagePrefix(id, 'react-pdf'),
              },
              {
                name: 'vendor-chart',
                priority: 50,
                entriesAware: true,
                maxSize: 1024 * 1024,
                test: (id: string) => isPackagePrefix(id, 'd3'),
              },
              {
                name: 'vendor-icons',
                priority: 45,
                test: (id: string) => isPackage(id, 'lucide-react'),
              },
              {
                name: 'vendor-i18n',
                priority: 40,
                test: (id: string) =>
                  isAnyPackage(id, ['i18next', 'react-i18next']),
              },
              {
                name: 'vendor-dnd',
                priority: 35,
                test: (id: string) => isPackagePrefix(id, '@dnd-kit/'),
              },
              {
                name: 'vendor-security',
                priority: 30,
                test: (id: string) =>
                  isAnyPackage(id, ['dompurify', 'jsencrypt']),
              },
              {
                name: 'vendor-immer',
                priority: 25,
                test: (id: string) => isPackage(id, 'immer'),
              },
              {
                name: 'vendor-utils',
                priority: 20,
                test: (id: string) =>
                  isAnyPackage(id, [
                    'eventsource-parser',
                    'human-id',
                    'lodash',
                    'uuid',
                  ]),
              },
            ],
          },
        },
      },
    },
  }
})
