import { useEffect } from 'react'
import {
  infiniteQueryOptions,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query'
import {
  imageGenerations,
  isImageLinking,
  isImagePending,
  type ImageBatch,
} from '@/api/image-generations'
import { apiClient } from '@/api/client'
import { conversationAPI } from '@/api/conversation'
import { refreshPublishedWorks } from '@/hooks/artwork-keys'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useAuthStore } from '@/stores/auth'

export function imageOwner({
  user,
  tenant,
}: ReturnType<typeof useAuthStore.getState>) {
  return [tenant?.id, user?.id].join(':')
}

export const imageGenerationKeys = {
  all: (owner: string) => ['image-generations', owner] as const,
  usage: (owner: string, id: string) =>
    [...imageGenerationKeys.all(owner), 'usage', id] as const,
  gallery: (owner: string) =>
    [...imageGenerationKeys.all(owner), 'gallery'] as const,
  detail: (owner: string, id?: string) =>
    [...imageGenerationKeys.all(owner), 'detail', id] as const,
}

type History = InfiniteData<
  Awaited<ReturnType<typeof imageGenerations.list>>,
  string | undefined
>

// Preserve every loaded cursor. A late poll cannot resurrect a deleted batch
// or replace a newer terminal outcome with an older in-flight observation.
export function reconcileGallery(
  history: History | undefined,
  updates: ImageBatch[],
  prepend = false,
) {
  if (!history?.pages.length || !updates.length) return history
  const incoming = new Map(updates.map((batch) => [batch.id, batch]))
  let changed = false
  const pages = history.pages.map((page) => {
    const items = page.items.map((batch) => {
      const next = incoming.get(batch.id)
      if (!next) return batch
      incoming.delete(batch.id)
      if (
        isImageLinking(batch) &&
        next.state === 'succeeded' &&
        next.artwork &&
        !isImageLinking(next)
      ) {
        changed = true
        return next
      }
      if (
        !isImagePending(batch) ||
        (batch.state === 'running' && next.state === 'queued') ||
        batch.state === next.state
      )
        return batch
      changed = true
      return next
    })
    return { ...page, items }
  })
  if (prepend && incoming.size) {
    pages[0] = { ...pages[0], items: [...incoming.values(), ...pages[0].items] }
    changed = true
  }
  return changed ? { ...history, pages } : history
}

export function useImageGallery() {
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  const gallery = useInfiniteQuery(imageGalleryOptions(owner))
  const pending =
    gallery.data?.pages.flatMap((page) =>
      page.items.filter((row) => isImagePending(row) || isImageLinking(row)),
    ) ?? []
  const progress = useQueries({
    queries: pending.map((batch) => imageDetailOptions(owner, batch.id)),
    combine: (results) => ({
      updates: results.flatMap((result) => (result.data ? [result.data] : [])),
      failed: results.some((result) => result.isError),
    }),
  })
  useEffect(() => {
    if (
      !progress.updates.length ||
      owner !== imageOwner(useAuthStore.getState())
    )
      return
    const key = imageGenerationKeys.gallery(owner)
    const previous = client.getQueryData<History>(key)
    const updated = reconcileGallery(previous, progress.updates)
    if (updated !== previous) {
      client.setQueryData(key, updated)
      refreshPublishedWorks(client, owner, progress.updates)
    }
  }, [client, owner, progress.updates])
  return { ...gallery, progressError: progress.failed }
}

export function imageGalleryOptions(owner: string) {
  return infiniteQueryOptions({
    queryKey: imageGenerationKeys.gallery(owner),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      imageGenerations.list(pageParam, signal),
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    retry: false,
    staleTime: 1500,
    gcTime: 5000,
  })
}

function imageDetailOptions(owner: string, id?: string) {
  return queryOptions({
    queryKey: imageGenerationKeys.detail(owner, id),
    enabled: !!id,
    queryFn: ({ signal }) => imageGenerations.detail(id ?? '', signal),
    refetchInterval: (query) =>
      query.state.data &&
      !isImagePending(query.state.data) &&
      !isImageLinking(query.state.data)
        ? false
        : query.state.error
          ? 8000
          : 2000,
    retry: false,
    gcTime: 0,
  })
}

export function useImageBatchUsage(id: string) {
  return useQuery({
    queryKey: imageGenerationKeys.usage(useAuthStore(imageOwner), id),
    queryFn: ({ signal }) => imageGenerations.usage(id, signal),
    retry: false,
    gcTime: 0,
  })
}

export function useImageBatch(id?: string) {
  return useQuery(imageDetailOptions(useAuthStore(imageOwner), id))
}

async function asOwner<T>(operation: () => Promise<T>) {
  const current = apiClient.captureOwner()
  const result = await operation()
  if (!current()) throw new DOMException('Request superseded', 'AbortError')
  return result
}

export function useSubmitImage() {
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  const queryKey = imageGenerationKeys.gallery(owner)
  return useMutation({
    mutationFn: (body: Parameters<typeof imageGenerations.submit>[0]) =>
      asOwner(() => imageGenerations.submit(body)),
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    onSuccess: async (batch) => {
      refreshPublishedWorks(client, owner, [batch])
      // A list requested before acceptance cannot know about this new job.
      if (client.getQueryData(queryKey)) {
        await client.cancelQueries({ queryKey })
        client.setQueryData<History>(queryKey, (history) =>
          reconcileGallery(history, [batch], true),
        )
      } else {
        await client.invalidateQueries({ queryKey })
      }
    },
    onError: () =>
      owner === imageOwner(useAuthStore.getState())
        ? client.invalidateQueries({ queryKey })
        : undefined,
  })
}

export function useSaveImageBatch() {
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => asOwner(() => imageGenerations.save(id)),
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    onSuccess: (batch) => {
      client.setQueryData(imageGenerationKeys.detail(owner, batch.id), batch)
      return client.invalidateQueries({
        queryKey: imageGenerationKeys.gallery(owner),
      })
    },
  })
}

export function useRemoveImageBatch() {
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => asOwner(() => imageGenerations.remove(id)),
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    onSuccess: (_, id) => {
      client.removeQueries({ queryKey: imageGenerationKeys.detail(owner, id) })
      return client.invalidateQueries({
        queryKey: imageGenerationKeys.gallery(owner),
      })
    },
  })
}

export function useUploadImage() {
  return useMutation({
    mutationFn: (file: File) => asOwner(() => conversationAPI.uploadInfo(file)),
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
  })
}
