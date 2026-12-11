import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  collectStaticAssets,
  profileRouteBundles,
} from '../profile-route-bundles.mjs'

test('counts the entry and route static closure once and excludes unopened dynamic resources', () => {
  const manifest = {
    entry: { file: 'entry.js', imports: ['shared'], dynamicImports: ['route'] },
    route: {
      file: 'route.js',
      imports: ['shared'],
      css: ['route.css'],
      dynamicImports: ['preview'],
    },
    shared: { file: 'shared.js', imports: ['entry'], assets: ['font.woff2'] },
    preview: { file: 'preview.js' },
  }
  assert.deepEqual(collectStaticAssets(manifest, ['entry', 'route']), [
    'entry.js',
    'route.css',
    'route.js',
    'shared.js',
  ])
  assert.ok(
    collectStaticAssets(manifest, ['entry', 'route'], {
      includeReferencedAssets: true,
    }).includes('font.woff2'),
  )
  assert.throws(
    () => collectStaticAssets(manifest, ['missing']),
    /Missing manifest chunk/,
  )
})

function writeDist(context, manifest) {
  const dist = mkdtempSync(path.join(tmpdir(), 'route-bundles-'))
  context.after(() => rmSync(dist, { recursive: true, force: true }))
  mkdirSync(path.join(dist, '.vite'), { recursive: true })
  writeFileSync(
    path.join(dist, '.vite/manifest.json'),
    JSON.stringify(manifest),
  )
  for (const chunk of Object.values(manifest))
    for (const file of [chunk.file, ...(chunk.css ?? [])])
      writeFileSync(path.join(dist, file), `/* ${file} */`)
  return dist
}

const lazy = (file, imports = []) => ({ file, imports, isDynamicEntry: true })
const splitManifest = () => ({
  'index.html': { file: 'entry.js', isEntry: true, imports: ['shared'] },
  'agent/share/index.html': {
    file: 'share.js',
    isEntry: true,
    imports: ['shared'],
    css: ['share.css'],
  },
  'chats/widget/index.html': {
    file: 'widget.js',
    isEntry: true,
    imports: ['shared'],
  },
  shared: { file: 'shared.js' },
  'src/components/layout/Layout.tsx': lazy('frame.js', ['shared']),
  'src/pages/auth/LoginPage.tsx': lazy('login.js'),
  'src/pages/home/index.ts': lazy('home.js', ['shared']),
  'src/pages/search/detail/SearchDetailPage.tsx': lazy('search.js'),
  'src/pages/agent/index.tsx': lazy('agent.js'),
})

test('a first visit is the entry, the workbench frame for signed-in pages, and the page', (context) => {
  const report = profileRouteBundles(writeDist(context, splitManifest()))

  assert.equal(report.entryFile, 'entry.js')
  assert.deepEqual(report.entry.assets, ['entry.js', 'shared.js'])
  // The sign-in page has no frame around it.
  assert.deepEqual(report.routes.Login.assets, [
    'entry.js',
    'login.js',
    'shared.js',
  ])
  assert.deepEqual(report.routes.Home.assets, [
    'entry.js',
    'frame.js',
    'home.js',
    'shared.js',
  ])
  // Documents served to other sites start from their own entries.
  assert.deepEqual(report.documents.Share.assets, [
    'share.css',
    'share.js',
    'shared.js',
  ])
  assert.deepEqual(report.documents.Widget.assets, ['shared.js', 'widget.js'])
  // Style sheets are also counted on their own, as written to disk.
  assert.equal(report.documents.Share.cssBytes, '/* share.css */'.length)
  assert.equal(report.documents.Widget.cssBytes, 0)
})

test('a page or frame pulled back into the entry fails the report', (context) => {
  for (const [key, message] of [
    ['src/pages/home/index.ts', /Missing lazy route chunk: Home/],
    [
      'src/components/layout/Layout.tsx',
      /Missing lazy route chunk: workbench frame/,
    ],
    ['chats/widget/index.html', /Missing document entry: Widget/],
  ]) {
    const manifest = splitManifest()
    // Statically imported modules have no chunk, hence no manifest key.
    delete manifest[key]
    assert.throws(
      () => profileRouteBundles(writeDist(context, manifest)),
      message,
      key,
    )
  }
})
