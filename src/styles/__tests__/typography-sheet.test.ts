import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { test } from 'node:test'
import { compile } from '@tailwindcss/node'

// The typography plugin's .prose rules ship with the chunks that render
// Markdown (styles/typography.css) instead of the main sheet. Three things
// keep that working: the main sheet must not generate them, the second sheet
// must generate exactly them into a layer below `utilities`, and a module
// that uses one of the classes must import the second sheet.

const sourceRoot = path.resolve(import.meta.dirname, '../..')
const styles = path.join(sourceRoot, 'styles')
const read = (file: string) => readFile(path.join(sourceRoot, file), 'utf8')

/** The class list of an `@source inline(...)` or `@source not inline(...)`. */
function inlineList(css: string, negated: boolean) {
  const pattern = negated
    ? /@source not inline\('([^']*)'\)/u
    : /@source inline\('([^']*)'\)/u
  const match = pattern.exec(css)
  assert.ok(match, `no @source ${negated ? 'not ' : ''}inline(...) found`)
  return match[1].split(/\s+/u).filter(Boolean).sort()
}

/** Cascade order: each layer counts from the statement that first names it. */
function layerOrder(css: string) {
  const order: string[] = []
  for (const match of css.matchAll(/@layer\s+([\w\s,.-]+?)\s*[;{]/gu)) {
    for (const name of match[1].split(',').map((part) => part.trim())) {
      if (name && !order.includes(name)) order.push(name)
    }
  }
  return order
}

// `prose`, `prose-sm`, `dark:prose-invert`; not `max-w-prose`, and not a
// `prose-headings:` variant in front of another utility.
const TYPOGRAPHY_NAME = /^(?:[a-z0-9-]+:)*prose(?:-[a-z0-9]+)*$/u
const SHEET_IMPORT = "import '@/styles/typography.css'"
// The main sheet reads every word of these files as a possible class
// (index.css: `@source './'` and `'../index.html'`, less the `@source not`
// paths; Tailwind itself skips style sheets and binary files).
const NOT_READ =
  /\.(?:css|md|png|jpe?g|webp|avif|gif|ico|svg|woff2?|ttf|otf|wasm|mp4|pdf)$/iu
const NOT_SCANNED = /[\\/]__(?:tests|dev)__[\\/]|\.test\.tsx?$/u
// With every typography class allowed, to tell a class from a word.
const PROBE = [
  "@reference 'tailwindcss';",
  "@reference '../themes/tailwind.css';",
  '@tailwind utilities source(none);',
].join('\n')

async function typographyClassesInSource() {
  const entries = await readdir(sourceRoot, {
    recursive: true,
    withFileTypes: true,
  })
  const files = entries
    .filter((entry) => entry.isFile() && !NOT_READ.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .filter((file) => !NOT_SCANNED.test(file))
  files.push(path.join(sourceRoot, '../index.html'))
  const users = new Map<string, Set<string>>()
  const scan = async (file: string) => {
    const text = await readFile(file, 'utf8')
    if (!text.includes('prose')) return
    const names = text
      .split(/[^\w:-]+/u)
      .map((word) => word.replace(/^[:-]+|[:-]+$/gu, ''))
      .filter((word) => TYPOGRAPHY_NAME.test(word))
    if (names.length) users.set(file, new Set(names))
  }
  for (let start = 0; start < files.length; start += 128)
    await Promise.all(files.slice(start, start + 128).map(scan))

  const names = new Set([...users.values()].flatMap((found) => [...found]))
  const probe = await compile(PROBE, { base: styles, onDependency() {} })
  const css = probe.build([...names])
  const generated = (name: string) =>
    new RegExp(`\\.${name.replace(/:/gu, '\\\\:')}(?![\\w-])`, 'u').test(css)
  const classes = [...names].filter(generated).sort()
  const withoutImport: string[] = []
  for (const [file, found] of users) {
    if (!/\.tsx?$/u.test(file)) continue
    if (![...found].some((name) => classes.includes(name))) continue
    const text = await readFile(file, 'utf8')
    if (!text.includes(SHEET_IMPORT))
      withoutImport.push(path.relative(sourceRoot, file))
  }
  return { classes, withoutImport: withoutImport.sort() }
}

test('the main sheet does not generate the typography rules', async () => {
  const entry = await read('index.css')
  const blocked = inlineList(entry, true)
  const css = (
    await compile(entry, { base: sourceRoot, onDependency() {} })
  ).build([...blocked, 'max-w-none'])
  // Every rule of the plugin excludes `.not-prose`; none is left.
  assert.doesNotMatch(css, /not-prose/u)
  assert.doesNotMatch(css, /--tw-prose-invert-body/u)
  // Overrides must also stay out of non-Markdown routes.
  assert.doesNotMatch(css, /\.prose pre code \{|--tw-prose-body:/u)
  assert.match(css, /\.max-w-none \{/u)
})

test('the typography sheet ships layered typography and its unlayered reading styles together', async () => {
  const sheet = await read('styles/typography.css')
  const compiler = await compile(sheet, { base: styles, onDependency() {} })
  // The build plugin scans no file for this sheet (`source(none)`). Scanning
  // would put every utility of the project in this layer a second time.
  assert.equal(compiler.root, 'none')
  const css = compiler.build([])
  const blocks = [...css.matchAll(/@layer ([\w-]+) \{/gu)].map((m) => m[1])
  assert.deepEqual(blocks, ['typography'])
  const reading = css.slice(0, css.indexOf('@layer typography {'))
  assert.match(reading, /\.prose pre code \{/u)
  assert.match(reading, /--tw-prose-body: var\(--color-fg\)/u)
  assert.match(reading, /background-color: var\(--color-code-bg\)/u)
  assert.doesNotMatch(reading, /!important/u)
  assert.match(css, /\.prose \{\s*color: var\(--tw-prose-body\);/u)
  assert.match(css, /\.prose-sm \{/u)
  assert.match(css, /--tw-prose-body: var\(--tw-prose-invert-body\)/u)
  // The dark variant is the app's own, read through the reference.
  assert.match(css, /\[data-theme=['"]dark['"]\]/u)
  // Nothing of the theme, the reset or the property fallbacks is repeated.
  assert.doesNotMatch(css, /@property|--color-fg:|box-sizing/u)
})

test('the typography layer is named between components and utilities', async () => {
  const result = await compile(
    '@import "./styles/application-reset.css";\n@import "./index.css";',
    { base: sourceRoot, onDependency() {} },
  )
  const order = layerOrder(result.build([]))
  const at = (name: string) => order.indexOf(name)
  assert.ok(at('typography') > at('components'), order.join(', '))
  assert.ok(at('typography') < at('utilities'), order.join(', '))
})

// The share and widget documents link this sheet ahead of the main one. A
// layer counts from the sheet that first names it: left to name only its
// own, `typography` would become the lowest layer there, under the reset.
test('the typography sheet states the same layer order as the main sheet, before its rules', async () => {
  const [sheet, app] = await Promise.all([
    read('styles/typography.css').then((css) =>
      compile(css, { base: styles, onDependency() {} }),
    ),
    compile('@import "./styles/application-reset.css";', {
      base: sourceRoot,
      onDependency() {},
    }),
  ])
  const css = sheet.build([])
  const stated = layerOrder(app.build([]))
  assert.deepEqual(stated, [
    'reset',
    'theme',
    'base',
    'xyflow',
    'components',
    'typography',
    'utilities',
  ])
  assert.deepEqual(layerOrder(css), stated)
  assert.ok(
    css.indexOf('@layer reset, theme, base, xyflow;') <
      css.indexOf('@layer typography {'),
  )
})

test('both sheets list the typography classes the source uses, and their users import the sheet', async () => {
  const [entry, sheet, source] = await Promise.all([
    read('index.css'),
    read('styles/typography.css'),
    typographyClassesInSource(),
  ])
  assert.ok(source.classes.includes('prose'), 'the scan found no prose class')
  // Left out of the second list, a class has no rules; left out of the
  // first, the main sheet generates it again.
  assert.deepEqual(inlineList(sheet, false), source.classes)
  assert.deepEqual(inlineList(entry, true), source.classes)
  assert.deepEqual(
    source.withoutImport,
    [],
    `these use a typography class without ${SHEET_IMPORT}`,
  )
})
