import {
  infiniteQueryOptions,
  queryOptions,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query'
import { APIError } from '@/api/client-types'
import { runsAPI } from '@/api/runs'
import type { RunStatus } from '@/lib/runs/contract.generated'
import { useAuthStore } from '@/stores/auth'

/**
 * Whether an agent has reliable runs, for the pages that only point to them.
 * What follows and changes a run is in `use-run-request`.
 */

const ENDED: ReadonlySet<RunStatus> = new Set<RunStatus>([
  'completed',
  'failed',
  'cancelled',
  'interrupted',
])

/** Runs belong to one person in one space, and so does what is cached. */
export const runOwner = ({
  user,
  tenant,
}: Pick<ReturnType<typeof useAuthStore.getState>, 'user' | 'tenant'>) =>
  [tenant?.id, user?.id].join(':')

export const runKeys = {
  all: (owner: string) => ['runs', owner] as const,
  target: (owner: string, agentId: string) =>
    [...runKeys.all(owner), 'target', agentId] as const,
  list: (owner: string, agentId: string) =>
    [...runKeys.all(owner), 'list', agentId] as const,
  run: (owner: string, runId: string) =>
    [...runKeys.all(owner), 'run', runId] as const,
  actions: (owner: string, runId: string) =>
    [...runKeys.run(owner, runId), 'actions'] as const,
}

/** An answer, even an unwelcome one, stays the same when asked for again. */
export const retryRunRead = (failures: number, error: Error) =>
  failures < 2 &&
  !(error instanceof APIError && error.status >= 200 && error.status < 500)

export const RUN_LIST_MS = 15_000

/** Whether this person can start a run of this agent now. */
export const runTargetOptions = (owner: string, agentId: string) =>
  queryOptions({
    queryKey: runKeys.target(owner, agentId),
    queryFn: ({ signal }) => runsAPI.target(agentId, signal),
    staleTime: 30_000,
    retry: retryRunRead,
  })

export const runListOptions = (owner: string, agentId: string) =>
  infiniteQueryOptions({
    queryKey: runKeys.list(owner, agentId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ signal, pageParam }) =>
      runsAPI.list(agentId, { before: pageParam }, signal),
    getNextPageParam: (page) => (page.more ? page.runs.at(-1)?.id : undefined),
    refetchInterval: ({ state }) =>
      state.data?.pages.some((page) =>
        page.runs.some((run) => !ENDED.has(run.status)),
      )
        ? RUN_LIST_MS
        : false,
    staleTime: 5_000,
    retry: retryRunRead,
  })

export const useRunTarget = (agentId: string, enabled = true) => {
  const owner = useAuthStore(runOwner)
  return useQuery({
    ...runTargetOptions(owner, agentId),
    enabled: enabled && Boolean(agentId),
  })
}

export const useRunList = (agentId: string, enabled = true) => {
  const owner = useAuthStore(runOwner)
  return useInfiniteQuery({
    ...runListOptions(owner, agentId),
    enabled: enabled && Boolean(agentId),
  })
}
