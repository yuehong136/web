import assert from 'node:assert/strict'
import test from 'node:test'
import {
  findLayerOrderProblems,
  layerOrder,
  linkedStyleSheets,
} from '../css-layer-order.mjs'

const canonical = ['reset', 'base', 'components', 'typography', 'utilities']
const main = {
  name: 'main.css',
  css: '@layer reset{a{color:red}}@layer base{b{}}@layer components;@layer typography;@layer utilities{.x{}}@layer properties{}',
}
const stated = {
  name: 'typography.css',
  css: '@layer reset,base,components,typography,utilities;@layer typography{.prose{}}',
}
const bare = { name: 'typography.css', css: '@layer typography{.prose{}}' }

test('reads the layers a sheet names in the order it first names them', () => {
  assert.deepEqual(layerOrder(main.css), [...canonical, 'properties'])
  assert.deepEqual(layerOrder('@layer a, b;\n@layer c { }\n@layer a { }'), [
    'a',
    'b',
    'c',
  ])
  assert.deepEqual(layerOrder(bare.css, ['reset']), ['reset', 'typography'])
})

test('lists the style sheets a document links, in order', () => {
  const html = `<link rel="modulepreload" href="/js/a.js">
    <link rel="stylesheet" crossorigin href="/assets/css/a.css">
    <link
      rel="stylesheet" href="./b.css?v=1">
    <link rel="preload" as="style" href="/c.css">`
  assert.deepEqual(linkedStyleSheets(html), ['/assets/css/a.css', './b.css'])
})

test('a sheet linked ahead of the main one must state the order itself', () => {
  const documents = [
    { name: 'index.html', sheets: [main] },
    { name: 'share/index.html', sheets: [bare, main] },
  ]
  assert.deepEqual(
    findLayerOrderProblems({ canonical, documents, sheets: [main, bare] }),
    [
      {
        document: 'share/index.html',
        kind: 'order',
        sheet: 'main.css',
        order: ['typography', 'reset', 'base', 'components', 'utilities'],
      },
    ],
  )
  documents[1].sheets = [stated, main]
  assert.deepEqual(
    findLayerOrderProblems({ canonical, documents, sheets: [main, stated] }),
    [],
  )
})

test('a layer first named by a sheet that loads later is reported', () => {
  const lazy = { name: 'canvas.css', css: '@layer xyflow{.node{}}' }
  const documents = [{ name: 'index.html', sheets: [main] }]
  assert.deepEqual(
    findLayerOrderProblems({ canonical, documents, sheets: [main, lazy] }),
    [
      {
        document: 'index.html',
        kind: 'late',
        sheet: 'canvas.css',
        layers: ['xyflow'],
      },
    ],
  )
  assert.deepEqual(
    findLayerOrderProblems({
      canonical: [...canonical, 'xyflow'],
      documents,
      sheets: [main],
    }),
    [{ document: 'index.html', kind: 'missing', missing: ['xyflow'] }],
  )
})
