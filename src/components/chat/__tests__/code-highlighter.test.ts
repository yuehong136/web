import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {
  highlightCode,
  loadCodeHighlighter,
} from '@/components/chat/code-highlighter'
import { CODE_THEME } from '@/components/chat/shiki-engine'

test('keeps all language loaders and one token-backed theme with a shared JavaScript engine', async () => {
  const ts = await loadCodeHighlighter('typescript')
  const python = await loadCodeHighlighter('python')
  assert.equal(ts.highlighter, python.highlighter)
  assert.deepEqual(ts.highlighter.getLoadedThemes(), [CODE_THEME.name])
  for (const [language, code] of [
    ['typescript', 'const answer: number = 42'],
    ['python', 'def answer():\n  return 42'],
  ]) {
    const html = ts.highlighter.codeToHtml(code, {
      lang: language,
      theme: CODE_THEME.name!,
    })
    // Colors are CSS variables that code-block.css maps to syntax-* tokens.
    assert.match(html, /color:var\(--shiki-token-keyword\)/)
    assert.doesNotMatch(html, /#[\da-f]{6}/i)
    assert.ok(!html.includes('undefined'))
  }
})

test('unknown model-supplied languages keep escaped readable code', async () => {
  const { highlighter, language } = await loadCodeHighlighter(
    'unregistered-model-language',
  )
  assert.equal(language, 'text')
  const html = highlighter.codeToHtml('<script>unsafe()</script>', {
    lang: language,
    theme: CODE_THEME.name!,
  })
  assert.ok(!html.includes('<script>'))
  assert.match(html, /&#x3C;script|&lt;script/)
})

test('highlights a block into a tree that survives being sent from the worker', async () => {
  const { language, tree } = await highlightCode(
    'const answer: number = 42',
    'typescript',
  )
  assert.equal(language, 'typescript')
  // Posted to the page with the structured clone algorithm: plain data only.
  const sent = structuredClone(tree)
  assert.deepEqual(sent, tree)
  const text = JSON.stringify(sent)
  assert.match(text, /color:var\(--shiki-token-keyword\)/)
  assert.doesNotMatch(text, /#[\da-f]{6}/i)

  // A language the model made up is highlighted as text and says so.
  const unknown = await highlightCode('<script>unsafe()</script>', 'made-up')
  assert.equal(unknown.language, 'text')
  assert.match(JSON.stringify(unknown.tree), /<script>unsafe\(\)<\/script>/)
})

// Shiki and its grammars run in the worker. A module on the page that loads
// them brings some 240 grammar chunks into the page's own graph and the
// tokeniser's long tasks back onto the main thread.
test('only the highlighting worker loads Shiki', () => {
  const shiki =
    /(?:\bfrom\s*|\bimport\s*\(?\s*)['"](?:shiki(?:\/[^'"]*)?|(?:@\/components\/chat|\.)\/(?:code-highlighter|shiki-engine))['"]/g
  const loads = (source: string) =>
    [...source.matchAll(shiki)].some(({ index }) => {
      // A type-only import is erased: `import type … from` is not a load.
      const statement = source.slice(
        Math.max(
          source.lastIndexOf('\nimport ', index),
          source.lastIndexOf('\nexport ', index),
          0,
        ),
        index,
      )
      return !/^\n?(?:import|export) type\b/.test(statement)
    })
  const loaders = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .map((file) => path.posix.join('src', file.replaceAll('\\', '/')))
    .filter((file) => /\.tsx?$/.test(file) && !file.includes('/__tests__/'))
    .filter((file) => loads(readFileSync(file, 'utf8')))
    .sort()
  assert.deepEqual(loaders, [
    'src/components/chat/code-highlight.worker.ts',
    'src/components/chat/code-highlighter.ts',
    'src/components/chat/shiki-engine.ts',
  ])
})
