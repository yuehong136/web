import { useRef } from 'react'
import {
  useInfiniteQuery,
  useIsMutating,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { newId } from '@/api/creative'
import type { SkillCard, SkillEdition } from '@/api/creative-recipes'
import { studioSkills } from '@/api/creative-skills'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useSession } from './session'

export const skillKeys = {
  root: (owner: string) => ['creative', owner, 'skills'] as const,
  write: (owner: string) => [...skillKeys.root(owner), 'write'] as const,
  shelf: (owner: string) => [...skillKeys.root(owner), 'shelf'] as const,
  editions: (owner: string, id?: string) =>
    [...skillKeys.root(owner), 'editions', id] as const,
}
type Write = (
  { edit: SkillEdition; base?: SkillCard } | { retire: SkillCard }
) & { request: string }
export function useSkills() {
  const { owner } = useSession()
  return useInfiniteQuery({
    queryKey: skillKeys.shelf(owner),
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) => studioSkills.list(pageParam, signal),
    getNextPageParam: (page) => page.next,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchInterval: 30000,
  })
}
export function useEditions(series?: string) {
  const { owner } = useSession()
  return useInfiniteQuery({
    queryKey: skillKeys.editions(owner, series),
    initialPageParam: null as number | null,
    queryFn: ({ signal, pageParam }) =>
      studioSkills.history(series!, pageParam, signal),
    enabled: !!series,
    getNextPageParam: (page) => page.next,
    gcTime: 0,
    retry: false,
  })
}
export function useWritingSkill() {
  const { owner } = useSession()
  return useIsMutating({ mutationKey: skillKeys.write(owner) }) > 0
}
export function useSkillWrites(onSave: (card: SkillCard) => void) {
  const { owner } = useSession()
  const cache = useQueryClient()
  const latch = useRef(false)
  const result = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationKey: skillKeys.write(owner),
    mutationFn: (op: Write) =>
      'retire' in op
        ? studioSkills.retire(op.retire, op.request)
        : studioSkills.put(op.edit, op.request, op.base),
    onSuccess: async (card) => {
      // Return to the newly written head even after working on page 2.
      await cache.invalidateQueries({ queryKey: skillKeys.root(owner) })
      onSave(card)
    },
    onSettled: () => {
      latch.current = false
    },
    onError: () =>
      void cache.invalidateQueries({ queryKey: skillKeys.root(owner) }),
    retry: false,
    gcTime: 0,
    networkMode: 'always',
  })
  function send(
    op: { edit: SkillEdition; base?: SkillCard } | { retire: SkillCard },
  ) {
    if (latch.current) return
    latch.current = true
    // Retry an identical failed request with the same key. The first response
    // may have been lost after commit, especially when creating a new series.
    const last = result.isError ? result.variables : undefined
    const same =
      last &&
      ('retire' in op
        ? 'retire' in last && last.retire.id === op.retire.id
        : 'edit' in last &&
          last.base?.id === op.base?.id &&
          JSON.stringify(last.edit) === JSON.stringify(op.edit))
    result.mutate({ ...op, request: same && last ? last.request : newId() })
  }
  return {
    ...result,
    save: (edit: SkillEdition, base?: SkillCard) => send({ edit, base }),
    retire: (retire: SkillCard) => send({ retire }),
  }
}
export type Shelf = ReturnType<typeof useSkills>
export type Writes = ReturnType<typeof useSkillWrites>
