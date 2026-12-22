import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { grammarLiterals } from '../vite/grammar-literals.mjs'

const { filter, handler } = grammarLiterals().transform

test('only transform the Shiki worker data declaration and preserve unknown shapes', () => {
  assert.equal(filter.id.test('/src/demo.mjs'), false)
  for (const value of ['[]', '{"__proto__":{}}', 'unrecognized']) {
    const declaration = `const lang = Object.freeze(JSON.parse(${JSON.stringify(value)}))`
    assert.equal(handler(declaration), undefined)
  }
  assert.equal(handler('const lang = fromSomewhereElse()'), undefined)
})

test('every optimized grammar, including its imports and escape sequences, matches Shiki', async (t) => {
  const root = dirname(
    fileURLToPath(import.meta.resolve('@shikijs/langs/javascript')),
  )
  const target = await mkdtemp(join(tmpdir(), 'grammar-modules-'))
  t.after(() => rm(target, { recursive: true, force: true }))
  const changed = []
  for (const name of await readdir(root)) {
    if (!name.endsWith('.mjs')) continue
    const path = join(root, name)
    const source = await readFile(path, 'utf8')
    const output = filter.id.test(path.replaceAll('\\', '/')) && handler(source)
    if (output) changed.push(name)
    await writeFile(join(target, name), output?.code ?? source)
  }
  assert.ok(changed.includes('javascript.mjs'))
  for (const name of changed) {
    const original = await import(pathToFileURL(join(root, name)))
    const transformed = await import(pathToFileURL(join(target, name)))
    assert.deepEqual(transformed.default, original.default, name)
    assert.ok(Object.isFrozen(transformed.default.at(-1)), name)
  }
  t.diagnostic(`Verified ${changed.length} compiled grammar modules`)
})

test('repeated rule shapes preserve field order, escaped keys and mutable children', async () => {
  const patterns = Array.from({ length: 720 }, (_, i) => {
    const capture = { 1: { name: 'token' + i } }
    return i % 2
      ? { 'capture"$&': capture, match: i, tags: [] }
      : { tags: [], match: i, 'capture"$&': capture }
  })
  const json = JSON.stringify({ patterns })
  const code =
    'const lang = Object.freeze(JSON.parse(' +
    JSON.stringify(json) +
    '))\nexport default lang'
  const { code: compiled } = handler(code)
  assert.ok(compiled.length < json.length)
  const { default: result } = await import(
    'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64')
  )
  assert.deepEqual(result.patterns, patterns)
  assert.deepEqual(result.patterns.map(Object.keys), patterns.map(Object.keys))
  result.patterns[0].tags.push('edited')
  assert.deepEqual(result.patterns[2].tags, [])
  assert.notEqual(
    result.patterns[0]['capture"$&'],
    result.patterns[2]['capture"$&'],
  )
})

test('long repeated values share text without aliasing independent grammar rules', async () => {
  const text = String.raw`(?i)^(?:a{3}|\\|\$&|"|[\s\S]|\u007f)$`.repeat(32)
  const body = {
    patterns: Array.from({ length: 70 }, () => ({
      match: text,
      tags: [text, true, null, 7],
    })),
    [text]: 's0',
  }
  const code =
    'const lang = Object.freeze(JSON.parse(' +
    JSON.stringify(JSON.stringify(body)) +
    '))\nexport default lang'
  const output = handler(code)
  assert.ok(output.code.length < code.length / 4)
  const module = await import(
    'data:text/javascript;base64,' + Buffer.from(output.code).toString('base64')
  )
  assert.deepEqual(module.default, body)
  const [first, second] = module.default.patterns
  assert.notEqual(first, second)
  assert.notEqual(first.tags, second.tags)
  assert.ok(Object.isFrozen(module.default))
})
