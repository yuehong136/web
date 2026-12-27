import { DataSourceStatus, type IDataSourceLog } from '../types'

/** What a source is doing, from its own status and its newest runs. */
export type SyncPhase =
  | 'notStarted'
  | 'unlinked'
  | 'running'
  | 'pruning'
  | 'queued'
  | 'waiting'
  | 'paused'
  | 'failed'

export interface SyncState {
  phase: SyncPhase
  /** False when no knowledge base uses the source, undefined while unknown. */
  linked?: boolean
  /** The run in progress. */
  current?: IDataSourceLog
  /** The newest sync that came to an end. */
  lastRun?: IDataSourceLog
  lastSuccess?: IDataSourceLog
  /** The run to explain: why syncing stopped, or why the last one failed. */
  failure?: IDataSourceLog
  nextRunAt?: number
  /** Knowledge bases among the newest runs, most recent first. */
  knowledgeBases: { id: string; name: string }[]
}

/** Syncing, or due to sync by itself. */
export const isDataSourceActive = (status?: DataSourceStatus) =>
  status === DataSourceStatus.RUNNING || status === DataSourceStatus.SCHEDULED

const isPrune = (log: IDataSourceLog) => log.task_type === 'prune'

function parseTime(value?: string | null): number | undefined {
  const time = value ? Date.parse(value) : NaN
  return Number.isFinite(time) ? time : undefined
}

/** When a finished run ended. */
export const finishedAt = (log: IDataSourceLog) => parseTime(log.update_date)

export const startedAt = (log: IDataSourceLog) => parseTime(log.time_started)

/** When a scheduled run is due; tasks that should run at once are dated 1970. */
export function dueAt(log: IDataSourceLog): number | undefined {
  const scheduledAt = parseTime(log.update_date)
  const minutes = isPrune(log) ? log.prune_freq : log.refresh_freq
  return scheduledAt === undefined ||
    minutes == null ||
    !Number.isFinite(minutes)
    ? undefined
    : scheduledAt + minutes * 60_000
}

export function describeSync(
  status: DataSourceStatus,
  history: { logs: IDataSourceLog[]; total: number } | undefined,
  now: number,
): SyncState {
  const logs = history?.logs ?? []
  const syncs = logs.filter((log) => !isPrune(log))
  const has = (state: DataSourceStatus) => (log: IDataSourceLog) =>
    log.status === state
  const linked = history && history.total > 0

  const current =
    syncs.find(has(DataSourceStatus.RUNNING)) ??
    logs.find(has(DataSourceStatus.RUNNING))
  const lastSuccess = syncs.find(has(DataSourceStatus.COMPLETED))
  const lastRun = syncs.find(
    (log) =>
      log.status === DataSourceStatus.COMPLETED ||
      log.status === DataSourceStatus.FAILED,
  )
  const due = syncs
    .filter(has(DataSourceStatus.SCHEDULED))
    .map(dueAt)
    .filter((time) => time !== undefined)
  const nextRunAt = due.length ? Math.min(...due) : undefined

  let phase: SyncPhase
  switch (status) {
    case DataSourceStatus.PENDING:
      phase = 'notStarted'
      break
    case DataSourceStatus.RUNNING:
      phase = current && isPrune(current) ? 'pruning' : 'running'
      break
    case DataSourceStatus.PAUSED:
      phase = 'paused'
      break
    case DataSourceStatus.FAILED:
      phase = 'failed'
      break
    default:
      phase =
        linked === false
          ? 'unlinked'
          : nextRunAt !== undefined && nextRunAt <= now
            ? 'queued'
            : 'waiting'
  }

  return {
    phase,
    linked,
    current,
    lastRun,
    lastSuccess,
    failure:
      phase === 'failed'
        ? logs.find(has(DataSourceStatus.FAILED))
        : phase === 'paused' && lastRun?.status === DataSourceStatus.FAILED
          ? lastRun
          : undefined,
    nextRunAt,
    knowledgeBases: [
      ...new Map(
        logs
          .filter((log) => log.kb_id && log.kb_name)
          .map((log) => [log.kb_id, { id: log.kb_id, name: log.kb_name }]),
      ).values(),
    ],
  }
}
