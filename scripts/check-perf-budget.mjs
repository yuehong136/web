#!/usr/bin/env node

/**
 * 运行时性能预算门禁。在 `npm run build` 与 `npm run profile:perf` 之后运行。
 *
 * 预算在 perf-budget.json，分两类：
 *  - hard  字节数、请求数、DOM 节点数。同一构建在任何机器上结果一致，超出即失败。
 *  - time  时间类指标。与机器有关：本机前后对比时强制（默认），
 *          CI 用 `--time report` 只列出不拦截。
 *
 * 预算只许下调不许上调；调整须在 docs/engineering-modernization-roadmap.md（ENG-11）记录。
 */

import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { evaluateBudget } from './perf-budget.mjs'

const { values: options } = parseArgs({
  options: {
    report: {
      type: 'string',
      default: 'output/playwright/round2/perf/perf-report.json',
    },
    time: { type: 'string', default: 'enforce' },
  },
})
if (!['enforce', 'report'].includes(options.time)) {
  console.error('--time 只接受 enforce 或 report。')
  process.exit(1)
}
if (!existsSync(options.report)) {
  console.error(`找不到 ${options.report}，请先运行 npm run profile:perf。`)
  process.exit(1)
}

const report = JSON.parse(readFileSync(options.report, 'utf8'))
const budget = JSON.parse(
  readFileSync(path.join('scripts', 'perf-budget.json'), 'utf8'),
)
const { rows, failed } = evaluateBudget(report.metrics, budget, {
  time: options.time,
})
const mark = { pass: '✅', fail: '❌', over: '⚠️' }

for (const kind of ['hard', 'time']) {
  console.log(kind === 'hard' ? '\n硬门槛' : `\n时间指标（${options.time}）`)
  const group = rows.filter((item) => item.kind === kind)
  // 只列出不拦截时，没跑的档位（例如 CI 不跑中端档）合并成一行。
  const skipped = group.filter((row) => row.status === 'skipped')
  for (const row of group.filter((item) => item.status !== 'skipped')) {
    const value = row.value === undefined ? '未测量' : row.value
    // 预算为 0（例如"没有长任务"）时没有占比可算。
    const share =
      row.value === undefined || row.max === 0
        ? ''
        : `（${((row.value / row.max) * 100).toFixed(1)}%）`
    console.log(
      `${mark[row.status]} ${row.metric}: ${value} / 预算 ${row.max}${share}`,
    )
  }
  if (skipped.length) console.log(`   另有 ${skipped.length} 项本次没有测量。`)
}

const failures = report.failures ?? []
for (const failure of failures)
  console.log(`❌ 测量失败 ${failure.scenario}: ${failure.message}`)

if (failed || failures.length) {
  console.error('\n❌ 运行时性能预算未通过。')
  process.exit(1)
}
console.log('\n✅ 运行时性能预算通过。')
