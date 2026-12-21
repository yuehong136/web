import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { katexFonts } from '../vite/katex-fonts.mjs'

const { filter, handler } = katexFonts().transform

test('every production math face keeps its original WOFF2 file and text rules', async () => {
  const path = new URL(import.meta.resolve('katex/dist/katex.min.css'))
  assert.ok(filter.id.test(path.pathname))
  const source = await readFile(path, 'utf8')
  const { code } = handler(source)
  const faces = (css) =>
    css.match(/url\(fonts\/KaTeX_[^)]+\.woff2\) format\("woff2"\)/g)
  assert.ok(faces(source).length > 10)
  assert.deepEqual(faces(code), faces(source))
  assert.equal(code.replace(/src:[^}]+/g, ''), source.replace(/src:[^}]+/g, ''))
  assert.doesNotMatch(code, /\.(woff|ttf)\)/)
  assert.equal(handler(code), undefined)
})

test('does not strip unknown fallbacks, other families or custom stylesheets', () => {
  assert.equal(filter.id.test('/src/katex/dist/katex.min.css'), false)
  assert.equal(filter.id.test('/node_modules/katex/dist/katex.css'), false)
  for (const name of ['KaTeX_A', 'Other']) {
    const different =
      'src:url(fonts/' +
      name +
      '.woff2) format("woff2"),url(fonts/KaTeX_B.woff) format("woff"),url(fonts/KaTeX_A.ttf) format("truetype")}'
    assert.equal(handler(different), undefined)
  }
})
