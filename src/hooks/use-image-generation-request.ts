import {
  infiniteQueryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { imageGenerations, isImagePending } from '@/api/image-generations'
import { apiClient } from '@/api/client'
import { uploadConversationAttachment } from '@/api/conversation-upload'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useAuthStore } from '@/stores/auth'

export const imageGenerationKeys = {
  all: (user: string | undefined) => ['image-generations', user] as const,
  gallery: (user: string | undefined) =>
    [...imageGenerationKeys.all(user), 'gallery'] as const,
  detail: (user: string | undefined, id?: string) =>
    [...imageGenerationKeys.all(user), 'detail', id] as const,
}

export function useImageGallery() {
  const user = useAuthStore((state) => state.user?.id)
  return useInfiniteQuery(imageGalleryOptions(user))
}

export function imageGalleryOptions(user: string | undefined) {
  return infiniteQueryOptions({
    queryKey: imageGenerationKeys.gallery(user),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      imageGenerations.list(pageParam, signal),
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    refetchInterval: (query) =>
      query.state.data?.pages.some((page) => page.items.some(isImagePending))
        ? 2500
        : false,
    retry: false,
    staleTime: 1500,
    gcTime: 5000,
  })
}

export function useImageBatch(id?: string) {
  const user = useAuthStore((state) => state.user?.id)
  return useQuery({
    queryKey: imageGenerationKeys.detail(user, id),
    enabled: !!id,
    queryFn: ({ signal }) => imageGenerations.detail(id ?? '', signal),
    refetchInterval: (query) =>
      query.state.data && isImagePending(query.state.data) ? 2000 : false,
    retry: false,
    gcTime: 0,
  })
}

async function asOwner<T>(operation: () => Promise<T>) {
  const current = apiClient.captureOwner()
  const result = await operation()
  if (!current()) throw new DOMException('Request superseded', 'AbortError')
  return result
}

export function useSubmitImage() {
  const user = useAuthStore((state) => state.user?.id)
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: Parameters<typeof imageGenerations.submit>[0]) =>
      asOwner(() => imageGenerations.submit(body)),
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    onSettled: () =>
      client.invalidateQueries({ queryKey: imageGenerationKeys.gallery(user) }),
  })
}

export function useSaveImageBatch() {
  const user = useAuthStore((state) => state.user?.id)
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => asOwner(() => imageGenerations.save(id)),
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    onSuccess: (batch) => {
      client.setQueryData(imageGenerationKeys.detail(user, batch.id), batch)
      return client.invalidateQueries({
        queryKey: imageGenerationKeys.gallery(user),
      })
    },
  })
}

export function useRemoveImageBatch() {
  const user = useAuthStore((state) => state.user?.id)
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => asOwner(() => imageGenerations.remove(id)),
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    onSuccess: (_, id) => {
      client.removeQueries({ queryKey: imageGenerationKeys.detail(user, id) })
      return client.invalidateQueries({
        queryKey: imageGenerationKeys.gallery(user),
      })
    },
  })
}

export function useUploadImage() {
  return useMutation({
    mutationFn: (file: File) =>
      asOwner(() => uploadConversationAttachment(file)),
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
  })
}
