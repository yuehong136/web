import { readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Static imports only. A lazy preview is an incremental cost, not cold start. */
export function collectStaticAssets(
  manifest,
  roots,
  { includeReferencedAssets = false } = {},
) {
  const visited = new Set()
  const assets = new Set()
  const visit = (key) => {
    if (visited.has(key)) return
    const chunk = manifest[key]
    if (!chunk) throw new Error(`Missing manifest chunk: ${key}`)
    visited.add(key)
    assets.add(chunk.file)
    for (const asset of [
      ...(chunk.css ?? []),
      ...(includeReferencedAssets ? (chunk.assets ?? []) : []),
    ])
      assets.add(asset)
    for (const dependency of chunk.imports ?? []) visit(dependency)
  }
  for (const root of roots) visit(root)
  return [...assets].sort()
}

/** The application document; the embed documents are entries of their own. */
const WEB_DOCUMENT = 'index.html'
/** The workbench frame: a lazy route that every signed-in page loads once. */
const WORKBENCH_FRAME = /components\/layout\/Layout\.tsx$/
/** What a first visit to each address loads: the entry, the frame, the page. */
const ROUTES = {
  Login: { page: /pages\/auth\/LoginPage\.tsx$/, frame: false },
  Home: { page: /pages\/home\/index\.ts$/, frame: true },
  Search: {
    page: /pages\/search\/detail\/SearchDetailPage\.tsx$/,
    frame: true,
  },
  Agent: { page: /pages\/agent\/index\.tsx$/, frame: true },
}
/** Documents served to other sites, by the manifest key of their entry. */
const DOCUMENTS = {
  Share: 'agent/share/index.html',
  Widget: 'chats/widget/index.html',
}

export function profileRouteBundles(dist = 'dist') {
  const manifest = JSON.parse(
    readFileSync(path.join(dist, '.vite/manifest.json'), 'utf8'),
  )
  const isEntry = (key) => Boolean(manifest[key]?.isEntry)
  if (!isEntry(WEB_DOCUMENT))
    throw new Error('The Web entry is missing from the manifest')
  const rawBytes = (assets) =>
    assets.reduce(
      (total, file) => total + statSync(path.join(dist, file)).size,
      0,
    )
  const summarize = (assets) => ({
    files: assets.length,
    rawBytes: rawBytes(assets),
    // Style sheets as the browser parses them, whatever the transfer encoding.
    cssBytes: rawBytes(assets.filter((file) => file.endsWith('.css'))),
    gzipBytes: assets.reduce(
      (total, file) =>
        total + gzipSync(readFileSync(path.join(dist, file))).length,
      0,
    ),
    assets,
  })
  const closure = (roots) => {
    const staticAssets = collectStaticAssets(manifest, roots)
    const referenced = collectStaticAssets(manifest, roots, {
      includeReferencedAssets: true,
    }).filter((asset) => !staticAssets.includes(asset))
    return {
      ...summarize(staticAssets),
      referencedAssets: summarize(referenced),
    }
  }
  // Every page, the frame included, must stay a lazy chunk of its own: one
  // that the entry imported statically would have no manifest key here.
  const lazyChunk = (name, pattern) => {
    const key = Object.keys(manifest).find(
      (candidate) =>
        pattern.test(candidate) && manifest[candidate].isDynamicEntry,
    )
    if (!key) throw new Error(`Missing lazy route chunk: ${name}`)
    return key
  }
  const frame = lazyChunk('workbench frame', WORKBENCH_FRAME)
  const routes = {}
  for (const [name, route] of Object.entries(ROUTES)) {
    const page = lazyChunk(name, route.page)
    routes[name] = {
      routeEntry: page,
      ...closure([WEB_DOCUMENT, ...(route.frame ? [frame] : []), page]),
    }
  }
  const documents = {}
  for (const [name, key] of Object.entries(DOCUMENTS)) {
    if (!isEntry(key)) throw new Error(`Missing document entry: ${name}`)
    documents[name] = { documentEntry: key, ...closure([key]) }
  }
  return {
    description:
      'Static JavaScript/CSS closure of a first visit: the entry, the workbench frame for signed-in pages, and the page (routes), or a document served to other sites (documents). gzip is the sum per file, not measured HTTP transfer. Referenced images/fonts are listed separately because importing a URL does not download it. Dynamic previews, workers, idle warm-ups and runtime URLs require network measurement.',
    entryFile: manifest[WEB_DOCUMENT].file,
    entry: summarize(collectStaticAssets(manifest, [WEB_DOCUMENT])),
    routes,
    documents,
    lazyResources: Object.entries(manifest)
      .filter(([key]) =>
        /artifact-workspace|document-preview|mindmap-drawer/.test(key),
      )
      .map(([key]) => ({
        entry: key,
        ...summarize(collectStaticAssets(manifest, [key])),
      })),
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const report = profileRouteBundles()
  const brief = ({ files, rawBytes, cssBytes, gzipBytes }) => ({
    files,
    rawBytes,
    cssBytes,
    gzipBytes,
  })
  const briefAll = (group) =>
    Object.fromEntries(
      Object.entries(group).map(([name, value]) => [name, brief(value)]),
    )
  const output = 'output/playwright/round2/route-bundles.json'
  mkdirSync(path.dirname(output), { recursive: true })
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`)
  console.log(
    JSON.stringify(
      {
        output,
        entry: brief(report.entry),
        routes: briefAll(report.routes),
        documents: briefAll(report.documents),
      },
      null,
      2,
    ),
  )
}
