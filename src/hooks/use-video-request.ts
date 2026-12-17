import { useMemo, useSyncExternalStore } from 'react'
import {
  infiniteQueryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { videos, awaitingVideo, type VideoJob } from '@/api/videos'
import { useAuthStore } from '@/stores/auth'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useDocumentImageEpoch } from '@/hooks/use-document-image'
import { createDocumentImageLeaseStore } from '@/lib/document-image-resources'

export function videoOwner({
  user,
  tenant,
}: ReturnType<typeof useAuthStore.getState>) {
  return [tenant?.id, user?.id].join(':')
}
const videoKeys = {
  list: (owner: string) => ['videos', owner, 'history'] as const,
  content: (owner: string, epoch: number, id: string) =>
    ['videos', owner, 'content', epoch, id] as const,
}
export function videoHistoryOptions(owner: string) {
  return infiniteQueryOptions({
    queryKey: videoKeys.list(owner),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ signal, pageParam }) => videos.list(pageParam, signal),
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.pages.some((page) => page.items.some(awaitingVideo))
        ? 6000
        : false,
    staleTime: 1500,
    gcTime: 5000,
  })
}
export function useVideoHistory() {
  return useInfiniteQuery(videoHistoryOptions(useAuthStore(videoOwner)))
}

function useVideoAction<T, V>(action: (input: V) => Promise<T>) {
  const client = useQueryClient()
  const owner = useAuthStore(videoOwner)
  return useMutation({
    mutationFn: action,
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    onSettled: () =>
      client.invalidateQueries({ queryKey: videoKeys.list(owner) }),
  })
}
export const useCreateVideo = () => useVideoAction(videos.submit)
export const useCancelVideo = () => useVideoAction(videos.cancel)
export const useRemoveVideo = () => useVideoAction(videos.remove)

// The media lease owns the authenticated Blob URL through unmount and session changes.
export function useVideoContent(job: VideoJob, open: boolean) {
  const epoch = useDocumentImageEpoch()
  const query = useQuery({
    enabled: open,
    queryKey: videoKeys.content(
      useAuthStore(videoOwner),
      epoch,
      open ? job.id : '',
    ),
    queryFn: ({ signal }) => videos.content(job, signal),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  })
  const store = useMemo(
    () =>
      createDocumentImageLeaseStore(
        query.data ?? null,
        epoch,
        'video:' + job.id,
      ),
    [epoch, query.data, job.id],
  )
  const url = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  )
  return { url, error: query.isError, retry: query.refetch }
}
