import { v4 as uuidv4 } from 'uuid'
import { useCallback, useEffect, useRef } from 'react'
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { skillsAPI } from '@/api/skills'
import type {
  AcceptedSkillOperation,
  SkillListParams,
  SkillSearchMode,
} from '@/api/skill-types'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { skillKeys } from './skill-query-keys'

export { skillKeys }

const live = { staleTime: 0, refetchOnWindowFocus: true }

function refreshAssets(client: QueryClient, except?: string) {
  void client.invalidateQueries({ queryKey: skillKeys.all })
  // Installation links and active status are live, even after a job is complete.
  void client.invalidateQueries({
    queryKey: skillKeys.operations(),
    predicate: ({ queryKey, state: { data } }) =>
      queryKey[1] !== except &&
      !!data &&
      typeof data === 'object' &&
      'installation' in data,
  })
}

// No content or identity crosses tabs. Each tab refreshes in its own session.
export function useSkillUpdates() {
  const client = useQueryClient()
  const channel = useRef<BroadcastChannel | null>(null)
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    let bus: BroadcastChannel
    try {
      bus = new BroadcastChannel('cairvo:skill-assets')
    } catch {
      // Some embedded contexts only allow a refresh on focus.
      return
    }
    channel.current = bus
    bus.onmessage = ({ data }) => {
      if (data === 'changed') refreshAssets(client)
    }
    return () => {
      channel.current = null
      bus.close()
    }
  }, [client])
  return useCallback(() => channel.current?.postMessage('changed'), [])
}

export const useSkillCapabilities = () =>
  useQuery({
    queryKey: skillKeys.capabilities(),
    queryFn: ({ signal }) => skillsAPI.capabilities(signal),
  })
export const useSkillModels = () =>
  useQuery({
    queryKey: skillKeys.models(),
    queryFn: ({ signal }) => skillsAPI.models(signal),
  })
export const useSkillSpaces = (params: SkillListParams) =>
  useQuery({
    ...live,
    queryKey: skillKeys.spaces(params),
    queryFn: ({ signal }) => skillsAPI.spaces(params, signal),
  })
export const useSkillSpace = (id: string) =>
  useQuery({
    ...live,
    queryKey: skillKeys.space(id),
    queryFn: ({ signal }) => skillsAPI.space(id, signal),
    enabled: !!id,
  })
export const useSkills = (space: string, params: SkillListParams) =>
  useQuery({
    ...live,
    queryKey: skillKeys.skills(space, params),
    queryFn: ({ signal }) => skillsAPI.skills(space, params, signal),
    enabled: !!space,
  })
export const useSkillDetail = (space: string, skill: string) =>
  useQuery({
    ...live,
    queryKey: skillKeys.skill(space, skill),
    queryFn: ({ signal }) => skillsAPI.skill(space, skill, signal),
    enabled: !!space && !!skill,
  })
export const useSkillFiles = (space: string, version: string) =>
  useQuery({
    queryKey: skillKeys.files(space, version),
    queryFn: ({ signal }) => skillsAPI.files(space, version, signal),
    enabled: !!version,
  })
export const useSkillFile = (space: string, version: string, path: string) =>
  useQuery({
    queryKey: skillKeys.file(space, version, path),
    queryFn: ({ signal }) => skillsAPI.file(space, version, path, signal),
    enabled: !!version && !!path,
    gcTime: 0,
  })
export const useSkillConfig = (space: string) =>
  useQuery({
    queryKey: skillKeys.config(space),
    queryFn: ({ signal }) => skillsAPI.config(space, signal),
    enabled: !!space,
  })
export const useSkillSearch = (
  space: string,
  query: string,
  mode: SkillSearchMode,
  page: number,
  enabled: boolean,
) =>
  useQuery({
    queryKey: skillKeys.search(space, query, mode, page),
    queryFn: ({ signal }) => skillsAPI.search(space, query, mode, page, signal),
    enabled: !!space && enabled,
  })
export const isSkillOperationTerminal = (state: string) =>
  ['succeeded', 'partial', 'failed'].includes(state)

export function useSkillOperation(id: string, notify: () => void) {
  const client = useQueryClient()
  const query = useQuery({
    ...live,
    queryKey: skillKeys.operation(id),
    queryFn: ({ signal }) => skillsAPI.operation(id, signal),
    enabled: !!id,
    refetchInterval: (current) =>
      current.state.error ||
      (current.state.data && isSkillOperationTerminal(current.state.data.state))
        ? false
        : 1500,
  })
  const state = query.data?.state
  useEffect(() => {
    if (!state || !isSkillOperationTerminal(state)) return
    refreshAssets(client, id)
    notify()
  }, [client, id, state, notify])
  return query
}

export function useSkillAction(
  onAccepted?: (operation: AcceptedSkillOperation) => void,
) {
  const client = useQueryClient()
  const keys = useRef(new Map<string, string>())
  const mutation = useMutation({
    mutationFn: (request: () => Promise<unknown>) => request(),
    // Import requests capture the selected files. Drop them when the dialog closes.
    gcTime: 0,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    retry: false,
    onError: () => {
      void client.invalidateQueries({ queryKey: skillKeys.all })
    },
    onSuccess: (result) => {
      void client.invalidateQueries({ queryKey: skillKeys.all })
      if (result && typeof result === 'object' && 'operation_id' in result) {
        keys.current.clear()
        const operation = result as AcceptedSkillOperation
        void client.invalidateQueries({
          queryKey: skillKeys.operation(operation.operation_id),
        })
        onAccepted?.(operation)
      }
    },
  })
  return {
    ...mutation,
    requestKey: (intent: string) => {
      const key = keys.current.get(intent) || uuidv4()
      keys.current.set(intent, key)
      return key
    },
  }
}
