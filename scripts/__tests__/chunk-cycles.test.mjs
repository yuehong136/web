import assert from 'node:assert/strict'
import test from 'node:test'
import { findStaticImportCycles } from '../chunk-cycles.mjs'

test('finds the chunks that import each other and nothing else', () => {
  const manifest = {
    entry: {
      file: 'entry.js',
      imports: ['shared'],
      dynamicImports: ['editor'],
    },
    shared: { file: 'shared.js' },
    // A group cut in two by size: each part imports the other.
    editor: { file: 'editor-a.js', imports: ['shared', 'editor-rest'] },
    'editor-rest': { file: 'editor-b.js', imports: ['editor'] },
    // Three parts in a ring, reached through a fourth that is not in it.
    slides: { file: 'slides.js', imports: ['ring-a'] },
    'ring-a': { file: 'ring-a.js', imports: ['ring-b'] },
    'ring-b': { file: 'ring-b.js', imports: ['ring-c', 'shared'] },
    'ring-c': { file: 'ring-c.js', imports: ['ring-a'] },
  }
  assert.deepEqual(findStaticImportCycles(manifest), [
    ['ring-a', 'ring-b', 'ring-c'],
    ['editor', 'editor-rest'],
  ])
})

test('a lazy import back to a chunk that loads it is not a cycle', () => {
  const manifest = {
    page: { file: 'page.js', imports: ['shared'], dynamicImports: ['dialog'] },
    dialog: { file: 'dialog.js', imports: ['shared', 'page'] },
    shared: { file: 'shared.js' },
    // Assets and chunks the manifest does not list are not followed.
    styled: { file: 'styled.js', imports: ['missing'], css: ['styled.css'] },
  }
  assert.deepEqual(findStaticImportCycles(manifest), [])
})

test('a long chain of imports does not overflow the stack', () => {
  const manifest = {}
  for (let index = 0; index < 20000; index++)
    manifest[`chunk-${index}`] = {
      file: `chunk-${index}.js`,
      imports: index < 19999 ? [`chunk-${index + 1}`] : ['chunk-19990'],
    }
  const [cycle, ...others] = findStaticImportCycles(manifest)
  assert.equal(others.length, 0)
  assert.equal(cycle.length, 10)
})
