#!/usr/bin/env node

/**
 * Bundle 体积预算门禁（零依赖）。在 `npm run build` 之后运行。
 *
 * 预算在 bundle-size-budget.json，基于实测值 +5% 余量，只许下调不许上调：
 *  - totalJsBytes       dist/js 全部 .js（不含 sourcemap）原始字节总量
 *  - entryGzipBytes     入口 chunk（index.html 的入口脚本）gzip 后字节数
 *  - firstLoadGzipBytes 首次访问的静态闭包（JS + CSS，按 manifest 遍历）gzip 合计，
 *                       按访问面分别设限：Shell（入口自身）、Login、Home、Search、Agent
 *                       （入口 + 工作台外壳 + 页面）以及 Share、Widget（独立文档）
 *  - firstLoadCssBytes  同一批静态闭包里样式表解码后的字节数（浏览器实际解析的量），
 *                       按访问面分别设限；Login、Home 的上限是性能方案 P3 的验收值 200 KB
 *  - maxChunkGzipBytes  最大单 chunk gzip 后字节数 —— 防止懒加载边界塌掉
 *  - assetsBytes        dist/assets 全部文件（样式、字体、图片、PDF worker）原始字节总量
 *
 * 页面、外壳若被入口静态引入，报告会直接报错（见 profile-route-bundles.mjs）。
 * 优化产物后请手动下调预算并在 docs/engineering-modernization-roadmap.md（ENG-4）记录。
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import path from 'node:path'
import { profileRouteBundles } from './profile-route-bundles.mjs'

const DIST_JS = path.join('dist', 'js')
const DIST_ASSETS = path.join('dist', 'assets')
const BUDGET_PATH = path.join('scripts', 'bundle-size-budget.json')

if (!existsSync(DIST_JS)) {
  console.error(`找不到 ${DIST_JS}，请先运行 npm run build。`)
  process.exit(1)
}

const budget = JSON.parse(readFileSync(BUDGET_PATH, 'utf8'))

function walkFiles(dir, wanted) {
  const files = []
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) files.push(...walkFiles(full, wanted))
    else if (wanted(entry)) files.push(full)
  }
  return files
}

const files = walkFiles(
  DIST_JS,
  (name) => name.endsWith('.js') && !name.endsWith('.map'),
)
const assetFiles = existsSync(DIST_ASSETS)
  ? walkFiles(DIST_ASSETS, (name) => !name.endsWith('.map'))
  : []
const assetsBytes = assetFiles.reduce(
  (total, file) => total + statSync(file).size,
  0,
)
let totalJsBytes = 0
let maxChunk = { file: null, gzip: 0 }

for (const file of files) {
  const content = readFileSync(file)
  totalJsBytes += content.length
  const gzip = gzipSync(content).length
  if (gzip > maxChunk.gzip) maxChunk = { file, gzip }
}

const report = profileRouteBundles()
const entryFile = path.join('dist', report.entryFile)
const entry = {
  file: entryFile,
  gzip: gzipSync(readFileSync(entryFile)).length,
}

// What a first visit downloads before anything is on screen, per surface.
const firstLoads = {
  Shell: report.entry,
  ...report.routes,
  ...report.documents,
}

const mb = (n) => `${(n / 1048576).toFixed(2)} MB`
const kb = (n) => `${(n / 1024).toFixed(0)} KB`
const kb1 = (n) => `${(n / 1024).toFixed(1)} KB`

const checks = [
  {
    name: 'JS 总量（raw）',
    actual: totalJsBytes,
    limit: budget.totalJsBytes,
    fmt: mb,
    detail: `${files.length} 个 chunk`,
  },
  {
    name: '入口 gzip',
    actual: entry.gzip,
    limit: budget.entryGzipBytes,
    fmt: kb,
    detail: entry.file,
  },
  ...Object.entries(firstLoads).map(([surface, closure]) => ({
    name: `首次访问静态闭包 gzip（${surface}）`,
    actual: closure.gzipBytes,
    limit: budget.firstLoadGzipBytes[surface],
    fmt: kb,
    detail: `${closure.files} 个 JS/CSS 文件`,
  })),
  ...Object.entries(firstLoads).map(([surface, closure]) => ({
    name: `首次访问样式解码后（${surface}）`,
    actual: closure.cssBytes,
    limit: budget.firstLoadCssBytes?.[surface],
    fmt: kb1,
    detail: `${closure.assets.filter((file) => file.endsWith('.css')).length} 个样式表`,
  })),
  {
    name: '最大 chunk gzip',
    actual: maxChunk.gzip,
    limit: budget.maxChunkGzipBytes,
    fmt: kb,
    detail: maxChunk.file,
  },
  {
    name: '静态资源总量（raw）',
    actual: assetsBytes,
    limit: budget.assetsBytes,
    fmt: mb,
    detail: `${DIST_ASSETS} 下 ${assetFiles.length} 个文件`,
  },
]

let failed = false
for (const c of checks) {
  if (typeof c.limit !== 'number') {
    console.error(
      `❌ ${c.name}: scripts/bundle-size-budget.json 缺少对应预算。`,
    )
    failed = true
    continue
  }
  const over = c.actual > c.limit
  if (over) failed = true
  const pct = ((c.actual / c.limit) * 100).toFixed(1)
  console.log(
    `${over ? '❌' : '✅'} ${c.name}: ${c.fmt(c.actual)} / 预算 ${c.fmt(c.limit)}（${pct}%）  ${c.detail}`,
  )
}

if (failed) {
  console.error(
    '\n❌ Bundle 超出预算。先确认是否能懒加载/拆包/换轻依赖；确属合理增长再上调 scripts/bundle-size-budget.json，并在 docs/engineering-modernization-roadmap.md（ENG-4）记录理由。',
  )
  process.exit(1)
}
console.log('\n✅ Bundle 体积预算通过。')
