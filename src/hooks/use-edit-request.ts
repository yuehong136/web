import { useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  imageEdits,
  type EditDraft,
  type EditItem,
  type EditState,
} from '@/api/image-edits'
import { artworkKeys } from '@/hooks/artwork-keys'
import {
  imageGenerationKeys,
  imageOwner,
} from '@/hooks/use-image-generation-request'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useAuthStore } from '@/stores/auth'

const read = { retry: false, gcTime: 0 } as const
const write = {
  ...read,
  networkMode: 'always',
  meta: { errorFeedback: MutationErrorFeedback.Local },
} as const
const listKey = (owner: string, work: string, base: string) =>
  [...artworkKeys.work(owner, work), 'edits', base] as const
export const inProgress = (item: EditItem) =>
  item.state === 'waiting' || item.state === 'running'

const usageKey = (owner: string, work: string, draft: string) =>
  [...artworkKeys.work(owner, work), 'edit-usage', draft] as const

export function useEditUsage(work: string, draft: string) {
  const owner = useAuthStore(imageOwner)
  return useQuery({
    ...read,
    queryKey: usageKey(owner, work, draft),
    queryFn: ({ signal }) => imageEdits.usage(work, draft, signal),
  })
}

export function useEditList(work: string, base: string) {
  const owner = useAuthStore(imageOwner)
  return useQuery({
    ...read,
    queryKey: listKey(owner, work, base),
    queryFn: ({ signal }) => imageEdits.list(work, base, signal),
    refetchOnWindowFocus: false,
  })
}

type Save = { content: EditState } & (
  { origin: EditDraft } | { fork: boolean; request_id: string }
)

export function useEditRequests(work: string, base: string, id?: string) {
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  const list = listKey(owner, work, base)
  const key = [...list, id] as const
  const gallery = imageGenerationKeys.gallery(owner)
  const sameOwner = () => owner === imageOwner(useAuthStore.getState())
  const current = useQuery({
    ...read,
    queryKey: key,
    queryFn: ({ signal }) => imageEdits.get(work, base, id!, signal),
    enabled: !!id,
    refetchOnWindowFocus: 'always',
    refetchInterval: (query) =>
      query.state.data?.items.some(inProgress)
        ? query.state.error
          ? 5000
          : 1500
        : false,
  })
  const jobs = current.data?.items.map((i) => i.id + '-' + i.state).join()
  const previous = useRef(jobs)
  useEffect(() => {
    if (jobs && previous.current !== jobs) {
      if (id && previous.current !== undefined) {
        void client.invalidateQueries({ queryKey: usageKey(owner, work, id) })
      }
      void client.invalidateQueries({
        queryKey: imageGenerationKeys.gallery(owner),
      })
    }
    previous.current = jobs
  }, [client, id, jobs, owner, work])
  const save = useMutation({
    ...write,
    mutationFn: (input: Save) =>
      'origin' in input
        ? imageEdits.save(input.origin, input.content)
        : imageEdits.create(
            work,
            base,
            input.content,
            input.request_id,
            input.fork,
          ),
    onSuccess: async (row) => {
      if (!sameOwner()) return
      const saved = [...list, row.id]
      await client.cancelQueries({ queryKey: saved })
      if (!sameOwner()) return
      client.setQueryData<EditDraft>(saved, (old) =>
        old && old.revision > row.revision ? old : row,
      )
      client.setQueryData<Awaited<ReturnType<typeof imageEdits.list>>>(
        list,
        (old) => {
          if (!old) return old
          const { id, revision, updated_at } = row
          return [
            { id, revision, updated_at },
            ...old.filter((i) => i.id !== id),
          ]
        },
      )
    },
  })
  const remove = useMutation({
    ...write,
    mutationFn: imageEdits.remove,
    onSuccess: async (_, row) => {
      if (!sameOwner()) return
      client.setQueryData<Awaited<ReturnType<typeof imageEdits.list>>>(
        list,
        (old) => old?.filter((i) => i.id !== row.id),
      )
      void client.invalidateQueries({ queryKey: gallery })
    },
  })
  // Never replay an interrupted paid POST. Reconcile with the durable task rows
  // even if the response was lost, and only ever poll the read endpoint.
  async function reconcile() {
    if (!sameOwner()) return
    void client.invalidateQueries({ queryKey: gallery })
    await client.invalidateQueries({ queryKey: key })
  }
  const plan = useMutation({
    ...write,
    mutationFn: (args: Parameters<typeof imageEdits.plan>) =>
      imageEdits.plan(...args),
  })
  const run = useMutation({
    ...write,
    mutationFn: (args: Parameters<typeof imageEdits.run>) =>
      imageEdits.run(...args),
    onSettled: reconcile,
  })
  const decide = useMutation({
    ...write,
    mutationFn: (args: Parameters<typeof imageEdits.decide>) =>
      imageEdits.decide(...args),
    onSettled: async (_, __, args) => {
      if (!sameOwner()) return
      if (args[1] === 'accept') {
        await client.invalidateQueries({
          queryKey: artworkKeys.all(owner),
          predicate: ({ queryKey: q }) =>
            q[2] === 'list' ||
            (q[3] === work && (q.length === 4 || q[4] === 'versions')),
        })
      }
      await reconcile()
    },
  })
  return { current, save, remove, plan, run, decide }
}
