import { expect, it } from 'vitest'
import { buildEvents, progressPercent } from '../wiki/build-progress'

it('keeps times and measured work without exposing provider or document text', () => {
  const trace = buildEvents(
    [
      'created task wiki',
      '',
      '09:48:59 Compiling wiki',
      '09:49:00 wiki MAP: file secret.pdf',
      'wiki REDUCE: dedup',
      'wiki PLAN: KB reconciliation',
      'wiki REFINE: writing 11 page(s)',
      'wiki REFINE: 3/11 pages written (secret-slug)',
      'Compiling structure batch 9 for template secret-template',
      '[ERROR] bearer secret-key',
      'ERROR: https://secret.example/',
      'Traceback: secret detail',
      '<img src="secret.png">',
      'Pause requested',
      'Compiled skill',
    ].join('\r\n'),
  )
  expect(trace.map((row) => row.key)).toEqual([
    'queued',
    'running',
    'logMap',
    'logReduce',
    'logPlan',
    'logRefine',
    'logPages',
    'logBatch',
    'failed',
    'failed',
    'failed',
    'logHidden',
    'buildStopped',
    'complete',
  ])
  expect(trace[1].time).toBe('09:48:59')
  expect(trace[6]).toMatchObject({ done: '3', total: '11' })
  expect(trace[7]).toMatchObject({ number: '9' })
  expect(JSON.stringify(trace)).not.toMatch(/secret|Bearer|<img/i)
})

it('keeps a bounded tail even if the provider repeats exceptionally long lines', () => {
  expect(buildEvents(' \r\n   ')).toEqual([])
  const rows = buildEvents(
    'X'.repeat(40000) +
      '\n' +
      'Compiling artifact\n'.repeat(120) +
      '[ERROR] secret',
  )
  expect(rows).toHaveLength(100)
  expect(rows.at(-1)?.key).toBe('failed')
  expect(buildEvents('X'.repeat(40000))).toEqual([{ key: 'logHidden' }])
  expect([-1, 0, NaN, 0.1, 0.996, 1, 1.01].map(progressPercent)).toEqual([
    0, 0, 0, 10, 99, 100, 100,
  ])
})

it('classifies structure tasks and never includes untrusted log text', () => {
  const rows = buildEvents(
    'Queued structure rebuild\nReading compiled document structures\nPublished 30 structure records.\nStructure build failed. Check sources and retry.\nPublished 7 structure records. EXTRA',
  )
  expect(rows.map((row) => row.key)).toEqual([
    'queued',
    'running',
    'complete',
    'failed',
    'logHidden',
  ])
  expect(JSON.stringify(rows)).not.toContain('EXTRA')
})
