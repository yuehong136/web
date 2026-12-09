import assert from 'node:assert/strict'
import test from 'node:test'
import { aggregateRuns, evaluateBudget, median } from '../perf-budget.mjs'

test('aggregates repeated runs into median, range and sample count', () => {
  assert.equal(median([5, 1, 3]), 3)
  assert.equal(median([4, 1, 3, 2]), 2.5)
  assert.deepEqual(
    aggregateRuns([
      { 'cold.Home.jsKB': 700.04, 'cold.fast.Home.lcpMs': 900 },
      { 'cold.Home.jsKB': 700.04, 'cold.fast.Home.lcpMs': 1200 },
      // A run that produced no paint entry leaves the metric out.
      { 'cold.Home.jsKB': 700.04, 'cold.fast.Home.lcpMs': null },
    ]),
    {
      'cold.fast.Home.lcpMs': { median: 1050, min: 900, max: 1200, runs: 2 },
      'cold.Home.jsKB': { median: 700, min: 700, max: 700, runs: 3 },
    },
  )
})

test('hard budgets always fail when exceeded or not measured', () => {
  const budget = { hard: { bytes: 100, nodes: 50, requests: 10 } }
  const metrics = { bytes: { median: 100 }, nodes: { median: 51 } }
  for (const time of ['enforce', 'report']) {
    const { rows, failed } = evaluateBudget(metrics, budget, { time })
    assert.equal(failed, true)
    assert.deepEqual(
      rows.map((row) => [row.metric, row.status]),
      [
        ['bytes', 'pass'],
        ['nodes', 'fail'],
        ['requests', 'fail'],
      ],
    )
  }
})

test('time budgets fail only when enforced', () => {
  const budget = {
    hard: { bytes: 100 },
    time: { lcpMs: 2000, tbtMs: 300, midLcpMs: 5000 },
  }
  const metrics = {
    bytes: { median: 90 },
    lcpMs: { median: 2400 },
    tbtMs: { median: 120 },
  }
  const enforced = evaluateBudget(metrics, budget)
  assert.equal(enforced.failed, true)
  assert.deepEqual(
    enforced.rows.map((row) => [row.metric, row.status]),
    [
      ['bytes', 'pass'],
      ['lcpMs', 'fail'],
      ['tbtMs', 'pass'],
      ['midLcpMs', 'fail'],
    ],
  )

  const reported = evaluateBudget(metrics, budget, { time: 'report' })
  assert.equal(reported.failed, false)
  assert.deepEqual(
    reported.rows.map((row) => [row.metric, row.status]),
    [
      ['bytes', 'pass'],
      ['lcpMs', 'over'],
      ['tbtMs', 'pass'],
      // A profile the run left out is not a failure when only reporting.
      ['midLcpMs', 'skipped'],
    ],
  )
})
