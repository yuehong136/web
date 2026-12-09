// Pure helpers for the runtime performance report and its budget. The report
// is written by scripts/browser/perf-harness.mjs and checked by
// scripts/check-perf-budget.mjs.

const round = (value) => Math.round(value * 10) / 10

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2
}

/**
 * Folds the flat metric maps of repeated runs into one entry per metric. A
 * metric missing from some runs is aggregated over the runs that have it.
 */
export function aggregateRuns(runs) {
  const samples = new Map()
  for (const run of runs)
    for (const [name, value] of Object.entries(run)) {
      if (typeof value !== 'number' || !Number.isFinite(value)) continue
      if (!samples.has(name)) samples.set(name, [])
      samples.get(name).push(value)
    }
  return Object.fromEntries(
    [...samples.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, values]) => [
        name,
        {
          median: round(median(values)),
          min: round(Math.min(...values)),
          max: round(Math.max(...values)),
          runs: values.length,
        },
      ]),
  )
}

/**
 * Compares report medians with the budget.
 *
 * `hard` metrics (bytes, request counts, DOM nodes) repeat exactly on any
 * machine and always fail when over budget or missing. `time` metrics depend
 * on the machine: with `time: 'report'` they are listed but never fail, and a
 * metric the run did not measure is `skipped`.
 */
export function evaluateBudget(metrics, budget, { time = 'enforce' } = {}) {
  const rows = []
  for (const kind of ['hard', 'time'])
    for (const [metric, max] of Object.entries(budget[kind] ?? {})) {
      const value = metrics[metric]?.median
      const enforced = kind === 'hard' || time === 'enforce'
      const status =
        value !== undefined && value <= max
          ? 'pass'
          : enforced
            ? 'fail'
            : value === undefined
              ? 'skipped'
              : 'over'
      rows.push({ metric, kind, max, value, status })
    }
  return { rows, failed: rows.some((row) => row.status === 'fail') }
}
