import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { APIError } from '@/api/client'
import {
  newSecret,
  teams,
  teamKeys,
  type Scope,
  type TeamInfo,
} from '@/api/creative-team'

type Intent = 'acquire' | 'release' | 'renew' | 'break'
type Seal = { id: string; key: string; until: number }
export function statusOptions(scope: Scope) {
  return {
    queryKey: teamKeys.info(scope),
    queryFn: ({ signal }: { signal: AbortSignal }) => teams.info(scope, signal),
    retry: false,
    refetchInterval: 12000,
    staleTime: 5000,
    gcTime: 0,
  }
}
// Only the tab that acquired a lease can use its proof. The lease itself, a
// public server snapshot, may be refreshed independently by the team dialog.
export function createLease() {
  let held: Seal | undefined
  let request: string | undefined
  let generation = 0
  function reset() {
    generation++
    held = undefined
    request = undefined
  }
  function validate(server?: TeamInfo) {
    return held &&
      held.id === server?.checkout?.id &&
      server.checkout.mine &&
      held.until > Date.now()
      ? held
      : undefined
  }
  async function run(
    scope: Scope,
    action: Intent,
    server: TeamInfo | undefined,
    base: string,
    signal?: AbortSignal,
  ) {
    const turn = ++generation
    const lease = validate(server)
    const clock = Date.now()
    if (action === 'acquire') request ??= newSecret()
    const key = request
    const proof = action === 'acquire' ? key : lease?.key
    const id = server?.checkout?.id
    if ((!id && action !== 'acquire') || (!proof && action !== 'break'))
      throw new APIError(409, 'CHECKOUT', 'checkout_expired')
    const latest = await teams.lock(
      scope,
      action === 'acquire'
        ? { action, proof: proof! }
        : action === 'break'
          ? { action, checkout_id: id! }
          : { action, checkout_id: id!, proof: proof! },
      action === 'acquire' ? base : undefined,
      signal,
    )
    if (generation !== turn) return
    if (action === 'release' || action === 'break') reset()
    else {
      const status = latest.checkout
      if (
        !status?.mine ||
        !proof ||
        (action === 'renew' && status.id !== lease?.id)
      ) {
        reset()
        throw new APIError(409, 'CHECKOUT', 'checkout_expired')
      }
      const remaining =
        Date.parse(status.expires_at) - Date.parse(latest.server_time)
      if (!Number.isFinite(remaining) || remaining <= 0)
        throw new APIError(409, 'CHECKOUT', 'checkout_expired')
      held = { id: status.id, key: proof, until: clock + remaining }
      request = undefined
    }
    return latest
  }
  return { run, reset, proof: (server?: TeamInfo) => validate(server)?.key }
}

export function useTeam(scope: Scope, active: boolean, revision: string) {
  const cache = useQueryClient()
  const [lease] = useState(createLease)
  const status = useQuery({ ...statusOptions(scope), enabled: active })
  const { pid, bid, owner } = scope
  const branch = useMemo(() => ({ pid, bid, owner }), [pid, bid, owner])
  const key = teamKeys.info(branch)
  const server = () => cache.getQueryData<TeamInfo>(key)
  const proof = () => lease.proof(server())
  const held = !!lease.proof(status.data)
  const refresh = async (next?: TeamInfo) => {
    if (next) {
      await cache.cancelQueries({ queryKey: key, exact: true })
      cache.setQueryData(key, next)
    } else await status.refetch()
  }
  const change = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: async (
      action: Exclude<Intent, 'break'> | { breakId: string },
    ) => {
      const latest = server()
      if (typeof action !== 'string' && action.breakId !== latest?.checkout?.id)
        throw new APIError(409, 'CHECKOUT', 'checkout_expired')
      return lease.run(
        branch,
        typeof action === 'string' ? action : 'break',
        latest,
        revision,
      )
    },
    onSuccess: async (next) => {
      if (next) await refresh(next)
    },
    onError: async () => {
      await refresh()
    },
  })
  const { isPending, mutate } = change
  const current = status.data?.checkout
  useEffect(() => {
    if (!active || !held || !current || isPending) return
    const renew = () => {
      if (!document.hidden) mutate('renew')
    }
    const timer = setTimeout(renew, 40000)
    document.addEventListener('visibilitychange', renew)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', renew)
    }
  }, [active, held, current, isPending, mutate])
  useEffect(() => {
    if (!active) return
    return () => {
      // Scope comes from the closing session, never from the new route.
      const data = cache.getQueryData<TeamInfo>(teamKeys.info(branch))
      const secret = lease.proof(data)
      lease.reset()
      if (secret && data?.checkout)
        void teams
          .lock(branch, {
            action: 'release',
            checkout_id: data.checkout.id,
            proof: secret,
          })
          .catch(() => undefined)
    }
  }, [active, branch, cache, lease])
  return { scope: branch, active, status, change, held, proof, refresh }
}
export type BranchTeam = ReturnType<typeof useTeam>
