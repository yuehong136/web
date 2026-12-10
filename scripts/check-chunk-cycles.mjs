#!/usr/bin/env node

/**
 * Fails when chunks of the build import each other. Run after `npm run build`.
 *
 *   --dist DIR   build to check (default dist)
 *
 * The usual cause is a `codeSplitting` group in vite.config.ts with `maxSize`:
 * a group cut by size is cut without regard to which part needs which. Drop
 * `maxSize` from that group, or keep the modules that need each other in one
 * group.
 */

import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { findStaticImportCycles } from './chunk-cycles.mjs'

const { values: options } = parseArgs({
  options: { dist: { type: 'string', default: 'dist' } },
})
const manifestPath = path.join(options.dist, '.vite', 'manifest.json')
if (!existsSync(manifestPath)) {
  console.error(`找不到 ${manifestPath}，请先运行 npm run build。`)
  process.exit(1)
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const cycles = findStaticImportCycles(manifest)
if (!cycles.length) {
  console.log(
    `✅ ${Object.keys(manifest).length} 个 chunk 之间没有静态引用环。`,
  )
  process.exit(0)
}

console.error(`❌ ${cycles.length} 组 chunk 互相静态引用：`)
for (const group of cycles) {
  console.error(`\n  ${group.length} 个 chunk`)
  for (const key of group) console.error(`    ${manifest[key].file}`)
}
console.error(
  '\n互相引用的 chunk 在生产构建里会按未定的顺序求值，加载时报 “x is not a function” 或 “Class extends value undefined”。通常是 vite.config.ts 里带 maxSize 的 codeSplitting 分组按体积切开造成的：去掉该分组的 maxSize，或把互相依赖的模块放进同一组。',
)
process.exit(1)
