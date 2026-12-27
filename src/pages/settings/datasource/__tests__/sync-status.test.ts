import { beforeEach, describe, expect, it } from 'vitest'
import i18n, { changeLanguage } from '@/locales/i18n'
import { explainSyncError } from '../detail/sync-error'
import { describeSync, dueAt } from '../detail/sync-status'
import { describeRun, formatUntil } from '../detail/sync-text'
import { DataSourceStatus, type IDataSourceLog } from '../types'

const now = Date.parse('2026-10-24T00:00:00Z')
const log = (values: Partial<IDataSourceLog>) =>
  ({
    kb_id: 'kb-1',
    kb_name: 'Handbook',
    task_type: 'sync',
    update_date: '2026-10-24T00:00:00Z',
    refresh_freq: 5,
    prune_freq: 17,
    status: DataSourceStatus.SCHEDULED,
    ...values,
  }) as IDataSourceLog
const history = (...logs: IDataSourceLog[]) => ({ logs, total: logs.length })

beforeEach(() => changeLanguage('en-US'))

describe('the state of a source', () => {
  it('uses the interval of the task and runs at once what is dated 1970', () => {
    expect(dueAt(log({}))).toBe(now + 5 * 60_000)
    expect(dueAt(log({ task_type: 'prune' }))).toBe(now + 17 * 60_000)
    expect(dueAt(log({ update_date: '1970-01-01T00:00:00Z' }))).toBeLessThan(
      now,
    )
    expect(dueAt(log({ update_date: 'invalid' }))).toBeUndefined()
    expect(dueAt(log({ refresh_freq: undefined }))).toBeUndefined()
  })

  it('tells waiting from about to start, whatever the order of the runs', () => {
    const later = log({ kb_id: 'kb-2', kb_name: 'Wiki', refresh_freq: 60 })
    const waiting = describeSync(
      DataSourceStatus.SCHEDULED,
      history(later, log({})),
      now,
    )
    expect(waiting).toMatchObject({
      phase: 'waiting',
      linked: true,
      nextRunAt: now + 5 * 60_000,
    })
    expect(waiting.knowledgeBases.map(({ name }) => name)).toEqual([
      'Wiki',
      'Handbook',
    ])
    expect(
      describeSync(DataSourceStatus.SCHEDULED, history(log({})), now + 600_000)
        .phase,
    ).toBe('queued')
  })

  it('does not count deletion checks as syncs', () => {
    const prune = log({
      task_type: 'prune',
      status: DataSourceStatus.COMPLETED,
    })
    const sync = log({ status: DataSourceStatus.COMPLETED })
    const state = describeSync(
      DataSourceStatus.SCHEDULED,
      history(prune, sync),
      now,
    )
    expect(state.lastRun).toBe(sync)
    expect(
      describeSync(
        DataSourceStatus.RUNNING,
        history({ ...prune, status: DataSourceStatus.RUNNING }),
        now,
      ).phase,
    ).toBe('pruning')
  })

  it('knows a source without knowledge bases only once the runs are read', () => {
    const status = DataSourceStatus.SCHEDULED
    expect(describeSync(status, undefined, now)).toMatchObject({
      phase: 'waiting',
      linked: undefined,
    })
    expect(describeSync(status, history(), now)).toMatchObject({
      phase: 'unlinked',
      linked: false,
    })
  })

  it('explains the run that stopped syncing, and nothing that is over', () => {
    const failed = log({ status: DataSourceStatus.FAILED })
    const done = log({ status: DataSourceStatus.COMPLETED })
    const failure = (status: DataSourceStatus, ...logs: IDataSourceLog[]) =>
      describeSync(status, history(...logs), now).failure
    expect(failure(DataSourceStatus.FAILED, done, failed)).toBe(failed)
    expect(failure(DataSourceStatus.PAUSED, failed, done)).toBe(failed)
    expect(failure(DataSourceStatus.PAUSED, done, failed)).toBeUndefined()
    expect(failure(DataSourceStatus.SCHEDULED, failed)).toBeUndefined()
  })
})

describe('why a sync failed', () => {
  it.each([
    [
      '3 document(s) failed during synchronization; checkpoint was not committed',
      'documents',
    ],
    ['Task timeout after 1740 seconds', 'timeout'],
    ["Exceeded '5' retries for function 'fetch'", 'rateLimit'],
    ['Client error 429 Too Many Requests', 'rateLimit'],
    ['Missing credentials for Notion credentials not loaded.', 'credentials'],
    ['HTTP 401 Unauthorized', 'credentials'],
    ['invalid_grant: Token has been expired or revoked.', 'credentials'],
    ["Access denied for user 'reader'@'10.0.0.8'", 'credentials'],
    ['HTTP 403 while fetching space ENG', 'permission'],
    [
      'An error occurred (AccessDenied) when calling ListObjectsV2',
      'permission',
    ],
    ['NoSuchBucket: The specified bucket does not exist', 'notFound'],
    ['Deleted-file reconciliation failed: HTTP 404', 'notFound'],
    ['Deleted-file reconciliation failed: unexpected payload', 'deletion'],
    ['HTTPSConnectionPool: Max retries exceeded with url', 'network'],
    ["Can't connect to MySQL server on 'db' (timed out)", 'network'],
    ["'NoneType' object is not subscriptable", 'unknown'],
    ['', 'unknown'],
    [undefined, 'unknown'],
  ])('%s', (message, kind) => {
    expect(explainSyncError(message).kind).toBe(kind)
  })

  it('counts the documents and leads to the settings that can help', () => {
    expect(
      explainSyncError('12 document(s) failed during synchronization').count,
    ).toBe(12)
    expect(explainSyncError('HTTP 401').section).toBe('connection')
    expect(explainSyncError('HTTP 404').section).toBe('scope')
    expect(explainSyncError('Task timeout after 9 seconds').section).toBe(
      'schedule',
    )
  })
})

describe('a run in words', () => {
  const run = (values: Partial<IDataSourceLog>) =>
    describeRun(i18n.t, log(values), now)

  it('says what came in instead of counting zeros', () => {
    const status = DataSourceStatus.COMPLETED
    expect(run({ status, new_docs_indexed: 0 })).toBe('Nothing new')
    expect(run({ status, new_docs_indexed: 1 })).toBe(
      '1 new or changed document',
    )
    expect(run({ status, new_docs_indexed: 12, error_count: 2 })).toBe(
      '12 new or changed documents · 2 failed',
    )
    // The backend acceptance reads this line.
    expect(
      run({
        status,
        task_type: 'prune',
        docs_removed_from_index: 2,
        error_count: 0,
      }),
    ).toBe('Removed 2 documents · 0 errors')
  })

  it('says when a run is due in the largest fitting unit', () => {
    expect(run({})).toBe('Starts in 5 minutes')
    expect(run({ update_date: '1970-01-01T00:00:00Z' })).toBe('Starting soon')
    expect(formatUntil(now + 20_000, now)).toBe('in 1 minute')
    expect(formatUntil(now + 3 * 3_600_000, now)).toBe('in 3 hours')
    expect(formatUntil(now + 72 * 3_600_000, now)).toBe('in 3 days')
  })

  it('says that a stopped run is over and what it kept', () => {
    const status = DataSourceStatus.PAUSED
    expect(run({ status, new_docs_indexed: 4 })).toBe(
      'Stopped after 4 documents',
    )
    expect(run({ status })).toBe('Stopped before anything was synced')
  })
})
