import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'vite'

const cacheDir = await mkdtemp('node_modules/.vite-cold-start-')
let server

try {
  server = await createServer({
    cacheDir,
    server: { host: '127.0.0.1', open: false, ws: false },
  })
  await server.listen(0)
  const baseUrl = server.resolvedUrls?.local[0]
  assert.ok(baseUrl, 'Vite did not bind a local HTTP address')

  async function fetchOk(path) {
    const response = await fetch(new URL(path, baseUrl), {
      signal: AbortSignal.timeout(15_000),
    })
    assert.equal(response.status, 200, `GET ${path}: ${response.statusText}`)
    return response
  }

  await (await fetchOk('/')).text()
  for (const [importer, optimizedFile] of [
    ['/src/pages/knowledge/documents/excel-column-extract.ts', 'xlsx.js'],
    [
      '/src/components/knowledge/document-preview/components/excel-preview.tsx',
      '@js-preview_excel.js',
    ],
  ]) {
    const source = await (await fetchOk(importer)).text()
    const optimizedUrl = source
      .split('"')
      .find((part) => part.startsWith(`/${cacheDir}/deps/${optimizedFile}?v=`))
    assert.ok(optimizedUrl, `Vite did not optimize ${optimizedFile}`)
    const response = await fetchOk(optimizedUrl)
    assert.match(response.headers.get('content-type') ?? '', /javascript/)
    await response.text()
    console.log(`Vite served optimized ${optimizedFile}`)
  }
} finally {
  await server?.close()
  await rm(cacheDir, { recursive: true, force: true })
}
