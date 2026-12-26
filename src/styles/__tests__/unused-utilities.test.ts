import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { test } from 'node:test'
import ts from 'typescript'

// Tailwind reads every word of the source as a possible class, comments and
// code included. index.css keeps some that nobody uses as a class out of the
// main sheet. One that does get used would silently have no effect.

const sourceRoot = path.resolve(import.meta.dirname, '../..')
const NOT_CLASSES = /[\\/](?:__tests__|__dev__|locales)[\\/]|\.test\.tsx?$/u

const isText = (node: ts.Node): node is ts.LiteralLikeNode =>
  ts.isStringLiteralLike(node) ||
  ts.isTemplateHead(node) ||
  ts.isTemplateMiddleOrTemplateTail(node)

test('no string in the source holds a utility that index.css leaves out', async () => {
  const css = await readFile(path.join(sourceRoot, 'index.css'), 'utf8')
  const lists = [...css.matchAll(/@source not inline\('([^']*)'\)/gu)]
  const left = new Set(
    lists
      .flatMap(([, list]) => list.split(/\s+/u))
      .filter((name) => !name.includes('prose')),
  )
  assert.ok(left.has('scrollbar') && left.has('!filter'))
  // As a class it stands between quotes or spaces. Parsing is slow.
  const mentions = new RegExp(
    `(?<=['"\`\\s])(?:${[...left].join('|')})(?=['"\`\\s])`,
    'u',
  )

  const used: string[] = []
  const check = async (file: string) => {
    const source = await readFile(path.join(sourceRoot, file), 'utf8')
    if (!mentions.test(source)) return
    const visit = (node: ts.Node) => {
      if (isText(node))
        for (const word of node.text.split(/\s+/u))
          if (left.has(word)) used.push(`${file}: ${word}`)
      ts.forEachChild(node, visit)
    }
    visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest))
  }
  const files = await readdir(sourceRoot, { recursive: true })
  await Promise.all(
    files
      .filter(
        (file) => /\.tsx?$/u.test(file) && !NOT_CLASSES.test(path.sep + file),
      )
      .map(check),
  )
  assert.deepEqual(used, [])
})
