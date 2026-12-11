#!/usr/bin/env node

/**
 * Fails when a document of the build reads the CSS layers in another order
 * than src/styles/layer-order.css states. Run after `npm run build`.
 *
 *   --dist DIR    build to check (default dist)
 *   --order FILE  the sheet that states the order
 *
 * The usual cause is a style sheet that ships apart from the main one and
 * puts rules in a layer without stating the order first: add
 * `@import './layer-order.css'` at its top (see src/styles/typography.css).
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import {
  findLayerOrderProblems,
  layerOrder,
  linkedStyleSheets,
} from './css-layer-order.mjs'

const { values: options } = parseArgs({
  options: {
    dist: { type: 'string', default: 'dist' },
    order: { type: 'string', default: 'src/styles/layer-order.css' },
  },
})
if (!existsSync(path.join(options.dist, 'index.html'))) {
  console.error(`找不到 ${options.dist}/index.html，请先运行 npm run build。`)
  process.exit(1)
}

const files = readdirSync(options.dist, { recursive: true }).map(String)
const read = (file) => readFileSync(path.join(options.dist, file), 'utf8')
const posix = (file) => file.split(path.sep).join('/')
const canonical = layerOrder(
  readFileSync(options.order, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''),
)
const sheets = files
  .filter((file) => file.endsWith('.css'))
  .map((file) => ({ name: posix(file), css: read(file) }))
const byName = new Map(sheets.map((sheet) => [sheet.name, sheet]))
const documents = files
  .filter((file) => file.endsWith('.html'))
  .map((file) => ({
    name: posix(file),
    sheets: linkedStyleSheets(read(file)).flatMap((href) => {
      const target = href.startsWith('/')
        ? href.slice(1)
        : path.posix.join(path.posix.dirname(posix(file)), href)
      return byName.get(target) ?? []
    }),
  }))

const problems = findLayerOrderProblems({ canonical, documents, sheets })
if (!problems.length) {
  console.log(
    `✅ ${documents.length} 个文档的样式层顺序一致：${canonical.join(' < ')}（${sheets.length} 个样式表）。`,
  )
  process.exit(0)
}

console.error(`❌ ${problems.length} 处样式层顺序问题：`)
for (const problem of problems) {
  if (problem.kind === 'order')
    console.error(
      `\n  ${problem.document}：读到 ${problem.sheet} 时层顺序变成 ${problem.order.join(' < ')}`,
    )
  else if (problem.kind === 'missing')
    console.error(
      `\n  ${problem.document}：它链接的样式表没有声明 ${problem.missing.join('、')}`,
    )
  else
    console.error(
      `\n  ${problem.document}：${problem.sheet} 用到的层 ${problem.layers.join('、')} 不在该文档已声明的层里`,
    )
}
console.error(
  `\n规范顺序是 ${canonical.join(' < ')}（${options.order}）。层的先后取决于文档里第一个提到它的样式表：单独成文件、又往某一层里写规则的样式表，要在开头 @import './layer-order.css'；新的层先加进该文件。否则这一层会排到最低或最高，它的规则被重置层压掉，或者压过工具类。`,
)
process.exit(1)
