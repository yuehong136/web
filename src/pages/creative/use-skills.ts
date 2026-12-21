import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { newId } from '@/api/creative'
import type { SkillCard, SkillEdition } from '@/api/creative-recipes'
import { studioSkills } from '@/api/creative-skills'
import { useSession } from './session'

export const skillKeys = {
  root: (owner: string) => ['creative', owner, 'skills'] as const,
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
export function useSkillWrites(onSave: (card: SkillCard) => void) {
  const { owner } = useSession()
  const cache = useQueryClient()
  const result = useMutation({
    mutationFn: (op: Write) =>
      'retire' in op
        ? studioSkills.retire(op.retire, op.request)
        : studioSkills.put(op.edit, op.request, op.base),
    onSuccess: async (card) => {
      // Return to the newly written head even after working on page 2.
      await cache.invalidateQueries({ queryKey: skillKeys.root(owner) })
      onSave(card)
    },
    onError: () =>
      void cache.invalidateQueries({ queryKey: skillKeys.root(owner) }),
    retry: false,
    gcTime: 0,
    networkMode: 'always',
  })
  return {
    ...result,
    save: (edit: SkillEdition, base?: SkillCard) =>
      result.mutate({ edit, base, request: newId() }),
    retire: (card: SkillCard) =>
      result.mutate({ retire: card, request: newId() }),
  }
}
export type Shelf = ReturnType<typeof useSkills>
export type Writes = ReturnType<typeof useSkillWrites>
