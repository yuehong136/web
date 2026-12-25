import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { runsAPI } from '@/api/runs'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { runClient } from '@/lib/runs/client'
import {
  UnconfirmedCommand,
  type Delivered,
  type RunCommand,
} from '@/lib/runs/command'
import { useAuthStore } from '@/stores/auth'
import { agentVersionQueryOptions } from './use-agent-query'
import { retryRunRead, RUN_LIST_MS, runKeys, runOwner } from './use-run-target'

const ACTIONS_MS = 5_000

/** What does not change while a run goes on: its agent, version and times. */
export const useRunSnapshot = (runId: string) => {
  const owner = useAuthStore(runOwner)
  return useQuery({
    queryKey: runKeys.run(owner, runId),
    queryFn: ({ signal }) => runClient.getRun(runId, signal),
    staleTime: 30_000,
    retry: retryRunRead,
  })
}

/** The published version of a run, for the names of its nodes and fields. */
export const useRunRelease = (
  agentId: string,
  revision: string | null | undefined,
) =>
  useQuery({
    ...agentVersionQueryOptions(agentId, revision ?? ''),
    enabled: Boolean(revision),
    staleTime: Infinity,
  })

/** The outcome of an action may still become known after the run has ended. */
export const useRunActions = (runId: string, watching: boolean) => {
  const owner = useAuthStore(runOwner)
  return useQuery({
    queryKey: runKeys.actions(owner, runId),
    queryFn: ({ signal }) => runsAPI.actions(runId, signal),
    refetchInterval: ({ state }) =>
      watching
        ? state.data?.actions.length
          ? ACTIONS_MS
          : RUN_LIST_MS
        : false,
    staleTime: 0,
    retry: retryRunRead,
  })
}

/** The events of one run, kept up to date for as long as somebody looks. */
export const useRunEvents = (agentId: string, runId: string) => {
  const client = useQueryClient()
  const owner = useAuthStore(runOwner)
  const follower = useMemo(() => runClient.subscribe(runId), [runId])
  const view = useSyncExternalStore(follower.subscribe, follower.getView)
  const { status } = view
  useEffect(() => {
    if (!status) return
    void client.invalidateQueries({ queryKey: runKeys.list(owner, agentId) })
    void client.invalidateQueries({ queryKey: runKeys.actions(owner, runId) })
  }, [agentId, client, owner, runId, status])
  return { view, refresh: follower.refresh }
}

/**
 * Sends one command at a time. Until its outcome is known, sending again goes
 * on with the same command, so that nothing is asked for twice.
 */
export const useRunCommand = (
  agentId: string,
  onDelivered: (delivered: Delivered) => void,
  /** A refusal often means that something else came first. */
  onRefused?: () => void,
) => {
  const client = useQueryClient()
  const owner = useAuthStore(runOwner)
  const held = useRef<RunCommand | null>(null)
  const busy = useRef(false)
  const mutation = useMutation({
    mutationFn: (command: RunCommand) => command.run(),
    // A paused command would look as if it were under way.
    networkMode: 'always',
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    onSettled: () => {
      busy.current = false
      return client.invalidateQueries({
        queryKey: runKeys.list(owner, agentId),
      })
    },
  })
  const { mutate } = mutation

  const run = (command: RunCommand) => {
    // Two clicks may arrive before the button is rendered as disabled.
    if (busy.current) return
    busy.current = true
    held.current = command
    mutate(command, { onSuccess: onDelivered, onError: onRefused })
  }
  const confirm = () => {
    if (held.current?.mayHaveHappened) run(held.current)
  }
  const send = (command: RunCommand) => {
    if (held.current?.mayHaveHappened) confirm()
    else run(command)
  }
  const unconfirmed = mutation.error instanceof UnconfirmedCommand
  return {
    send,
    /** Asks again what became of a command that is unconfirmed. */
    confirm,
    pending: mutation.isPending,
    /** The server may have done it. The person can only go on asking. */
    unconfirmed,
    error: unconfirmed ? null : mutation.error,
  }
}
