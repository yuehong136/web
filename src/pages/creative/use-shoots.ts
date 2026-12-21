import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { newId } from '@/api/creative'
import {
  shoots,
  shooting,
  type Shoot,
  type Direction,
  type Consent,
} from '@/api/creative-shoots'
import { studioSkills } from '@/api/creative-skills'
import type { SkillRequest } from '@/api/creative-recipes'
import { skillKeys } from './use-skills'
import { useSession } from './session'
import { useTake } from './shoot-store'

const key = (owner: string, pid: string, branch: string) =>
  ['creative', owner, 'shoots', pid, branch] as const
type Recent = Awaited<ReturnType<typeof shoots.recent>>
export function useShoots() {
  const { owner, pid, data, caps, assets, library } = useSession()
  const branch = data.revision.branch_id
  const feed = useQuery({
    queryKey: key(owner, pid, branch),
    queryFn: ({ signal }) => shoots.recent(pid, branch, signal),
    enabled: !!caps.shoots,
    retry: false,
    refetchInterval: (q) => (q.state.data?.items.some(shooting) ? 1800 : false),
  })
  useEffect(() => {
    if (!feed.data) return
    const newAssets = feed.data.assets.filter((a) => !library.has(a.id))
    if (newAssets.length) assets(newAssets)
  }, [feed.data, library, assets])
  return feed
}

export function useCatalog() {
  const { owner, caps } = useSession()
  return useQuery({
    queryKey: ['creative', owner, 'shoot-models'],
    queryFn: ({ signal }) => shoots.catalog(signal),
    enabled: !!caps.shoots,
    retry: false,
  })
}
export type Intent = { offer: Shoot; direction: Direction; request: string }
const local: Consent = {
  accept_metered: false,
  accept_unknown: false,
  acknowledge_previous: false,
}
type Command =
  | { kind: 'quote'; direction: Direction }
  | { kind: 'skill'; input: SkillRequest }
  | { kind: 'approve'; intent: Intent; consent: Consent }
  | { kind: 'collect' | 'stop'; id: string }

export function useShootActions() {
  const { pid, owner, data } = useSession()
  const id = key(owner, pid, data.revision.branch_id)
  const cache = useQueryClient(),
    draft = useTake()
  const [intent, review] = useState<Intent | null>(null)
  const latch = useRef(false)
  const request = useMutation({
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    mutationFn: async (cmd: Command): Promise<Intent | Shoot> => {
      if (cmd.kind === 'quote' || cmd.kind === 'skill') {
        const { direction, offer } =
          cmd.kind === 'skill'
            ? await studioSkills.quote(pid, cmd.input, newId())
            : {
                direction: cmd.direction,
                offer: await shoots.quote(pid, cmd.direction, newId()),
              }
        const request = newId()
        if (offer.scope.cost.calls) return { direction, offer, request }
        return shoots.approve(pid, offer, direction, local, request)
      }
      if (cmd.kind === 'approve') {
        const { offer, direction, request } = cmd.intent
        return shoots.approve(pid, offer, direction, cmd.consent, request)
      }
      return shoots.change(pid, cmd.id, cmd.kind)
    },
    onSuccess: async (result) => {
      if ('offer' in result) {
        review(result)
        return
      }
      review(null)
      if (result.scope.skill)
        void cache.invalidateQueries({ queryKey: skillKeys.root(owner) })
      await cache.cancelQueries({ queryKey: id })
      cache.setQueryData<Recent>(id, (prior) => ({
        items: [
          result,
          ...(prior?.items ?? []).filter((r) => r.id !== result.id),
        ].slice(0, 32),
        assets: prior?.assets ?? [],
      }))
      draft.setState({ history: true, playing: false, preview: null })
    },
    onSettled: (result) => {
      latch.current = false
      if (!result || !('offer' in result))
        void cache.invalidateQueries({ queryKey: id })
    },
  })
  function send(cmd: Command) {
    if (latch.current) return
    latch.current = true
    draft.setState({ playing: false })
    request.mutate(cmd)
  }
  return {
    busy: request.isPending,
    error: request.error,
    intent,
    close: () => {
      if (!latch.current) {
        review(null)
        request.reset()
      }
    },
    skill: (input: SkillRequest) => send({ kind: 'skill', input }),
    quote: (direction: Direction) => send({ kind: 'quote', direction }),
    approve: (intent: Intent, consent: Consent) =>
      send({ kind: 'approve', intent, consent }),
    change: (id: string, kind: 'stop' | 'collect') => send({ kind, id }),
  }
}
export type ShootActions = ReturnType<typeof useShootActions>
