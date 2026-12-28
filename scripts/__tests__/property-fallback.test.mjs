import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { compile, optimize } from '@tailwindcss/node'
import { dropPropertyFallback } from '../vite/property-fallback.mjs'

const root = path.resolve(import.meta.dirname, '../..')

async function tailwind(classes, minify) {
  const { build } = await compile("@import 'tailwindcss';", {
    base: root,
    onDependency() {},
  })
  return optimize(build(classes), { minify }).code
}

for (const minify of [false, true]) {
  test(`drops only Tailwind's @property fallback (minify: ${minify})`, async () => {
    const css = await tailwind(['translate-x-1', 'shadow-sm'], minify)
    assert.match(css, /-webkit-hyphens/)

    const kept = dropPropertyFallback(css)
    assert.doesNotMatch(kept, /-webkit-hyphens|@layer properties\s*\{/)
    assert.match(kept, /@property --tw-translate-x/)
    assert.match(kept, /\.translate-x-1/)
    assert.match(kept, /\.shadow-sm/)
    const braces = (text, brace) => text.split(brace).length
    assert.equal(braces(kept, '{'), braces(kept, '}'))
  })
}

test('the supported browsers all have @property', () => {
  const { browserslist } = JSON.parse(
    readFileSync(path.join(root, 'package.json'), 'utf8'),
  )
  const oldest = (name) =>
    Number(
      browserslist
        .find((entry) => entry.startsWith(`${name} `))
        ?.split('>=')[1],
    )
  assert.ok(oldest('Safari') >= 16.4)
  assert.ok(oldest('Firefox') >= 128)
})
