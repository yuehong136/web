import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { createDocumentImageLeaseStore } from '@/lib/document-image-resources'
import { useDocumentImageEpoch } from '@/hooks/use-document-image'
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { APIError } from '@/api/client'
import {
  imageArtworks,
  type ArtworkFilter,
  type ArtworkDetail,
  type RenderJob,
  type LayerOutput,
  type ArtworkPatch,
  type LayerText,
} from '@/api/image-artworks'
import { readDocumentImage } from '@/api/document-images'
import { artworkKeys } from '@/hooks/artwork-keys'
import {
  imageOwner,
  imageGenerationKeys,
} from '@/hooks/use-image-generation-request'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { createSubmissionIds } from '@/lib/submission-ids'
import { useAuthStore } from '@/stores/auth'

const read = { retry: false, gcTime: 0, refetchOnWindowFocus: false } as const
const write = {
  retry: false,
  meta: { errorFeedback: MutationErrorFeedback.Local },
} as const

export function useArtworkSupport() {
  const owner = useAuthStore(imageOwner)
  return useQuery({
    queryKey: artworkKeys.caps(owner),
    queryFn: ({ signal }) => imageArtworks.capabilities(signal),
    retry: false,
    staleTime: 30000,
  })
}

export function useWorks(filter: ArtworkFilter) {
  const owner = useAuthStore(imageOwner)
  return useInfiniteQuery({
    ...read,
    queryKey: artworkKeys.list(owner, filter),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      imageArtworks.search(filter, pageParam, signal),
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    refetchInterval: (query) =>
      query.state.dataUpdateCount < 5 &&
      query.state.data?.pages.some((page) =>
        page.items.some(
          (row) => row.cover_version_id && !row.thumbnail_file_id,
        ),
      )
        ? 2500
        : false,
  })
}

export function useWork(work: string) {
  return useQuery({
    ...read,
    queryKey: artworkKeys.work(useAuthStore(imageOwner), work),
    staleTime: 0,
    queryFn: ({ signal }) => imageArtworks.detail(work, signal),
    refetchInterval: (query) =>
      query.state.dataUpdateCount < 5 &&
      query.state.data?.versions.items.some(
        (v) => v.kind !== 'files' && !v.thumbnail_file_id,
      )
        ? 2000
        : false,
  })
}

export function useVersions(work: ArtworkDetail, parent?: string) {
  const result = useInfiniteQuery({
    ...read,
    queryKey: artworkKeys.versions(useAuthStore(imageOwner), work.id, parent),
    initialPageParam: undefined as string | undefined,
    enabled: !!parent || !!work.versions.next_cursor,
    queryFn: ({ pageParam, signal }) =>
      imageArtworks.versions(work.id, parent, pageParam, signal),
    getNextPageParam: (page) => page.next_cursor ?? undefined,
  })
  const pages = parent
    ? (result.data?.pages ?? [])
    : (result.data?.pages ?? [work.versions])
  return { ...result, items: pages.flatMap((page) => page.items) }
}

export function useVersion(work: string, id?: string) {
  return useQuery({
    ...read,
    queryKey: artworkKeys.version(useAuthStore(imageOwner), work, id),
    enabled: !!id,
    queryFn: ({ signal }) => imageArtworks.version(work, id!, signal),
  })
}
export function useDeletionImpact(work: string, id?: string) {
  return useQuery({
    ...read,
    queryKey: artworkKeys.impact(useAuthStore(imageOwner), work, id),
    queryFn: ({ signal }) => imageArtworks.impact(work, id, signal),
  })
}

export function useLayerTextSuggestion(
  work: string,
  id: string,
  layer: string,
  enabled: boolean,
) {
  return useQuery({
    ...read,
    queryKey: artworkKeys.suggestion(useAuthStore(imageOwner), work, id, layer),
    queryFn: ({ signal }) =>
      imageArtworks.textSuggestion(work, id, layer, signal),
    enabled,
    staleTime: 0,
  })
}

export function useLayerPreview(
  work: string,
  id: string,
  layer: string,
  text?: LayerText,
  enabled = true,
) {
  // A local revision keeps private overlay text out of query keys and URLs.
  const slot = useId()
  const epoch = useDocumentImageEpoch()
  const [current, setCurrent] = useState({ text, revision: 0 })
  const revision =
    current.text === text ? current.revision : current.revision + 1
  if (current.text !== text) setCurrent({ text, revision })
  const key = artworkKeys.preview(
    useAuthStore(imageOwner),
    work,
    id,
    layer,
    slot,
    revision,
  )
  const query = useQuery({
    ...read,
    queryKey: key,
    enabled,
    staleTime: Infinity,
    queryFn: ({ signal }) =>
      imageArtworks.preview(work, id, layer, text, signal),
  })
  const source = key.join('/')
  const lease = useMemo(
    () => createDocumentImageLeaseStore(query.data ?? null, epoch, source),
    [epoch, query.data, source],
  )
  const url = useSyncExternalStore(
    lease.subscribe,
    lease.getSnapshot,
    lease.getServerSnapshot,
  )
  return { url, error: query.error, refetch: query.refetch }
}

type Import = { batch: string; index: number }
type Edit =
  | { kind: 'patch'; revision: number; changes: ArtworkPatch }
  | { kind: 'favorite'; id: string; wanted: boolean }
  | { kind: 'compose'; id: string; output: LayerOutput }
  | { kind: 'remove'; id?: string; revision: number }

function ensureOwner(owner: string) {
  if (owner !== imageOwner(useAuthStore.getState()))
    throw new DOMException('Request superseded', 'AbortError')
}
export function useImportVersion() {
  const [keys] = useState(() => createSubmissionIds<Import>())
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  return useMutation({
    ...write,
    mutationFn: async (input: Import) => {
      const target = await imageArtworks.importBatch(
        input.batch,
        input.index,
        keys.request(input),
      )
      ensureOwner(owner)
      keys.confirm(input)
      return target
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: artworkKeys.all(owner) }),
        client.invalidateQueries({
          queryKey: imageGenerationKeys.gallery(owner),
        }),
      ])
    },
  })
}

export function useWorkCommand(work: string) {
  const [keys] = useState(() => createSubmissionIds<Edit>())
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  return useMutation({
    ...write,
    mutationFn: async (input: Edit) => {
      const key = keys.request(input)
      let next: string | undefined
      switch (input.kind) {
        case 'patch':
          await imageArtworks.patch(work, input.revision, input.changes, key)
          break
        case 'favorite':
          await imageArtworks.favorite(work, input.id, input.wanted)
          break
        case 'compose':
          next = (
            await imageArtworks.compose(work, input.id, input.output, key)
          ).version_id
          break
        case 'remove':
          await imageArtworks.remove(work, input.id, input.revision, key)
          break
      }
      ensureOwner(owner)
      keys.confirm(input)
      return next
    },
    onSuccess: async (_, input) => {
      if (input.kind === 'remove') {
        client.removeQueries({
          queryKey: artworkKeys.version(owner, work, input.id),
          exact: true,
        })
        void client.invalidateQueries({
          queryKey: imageGenerationKeys.gallery(owner),
        })
      }
      await client.invalidateQueries({
        queryKey: artworkKeys.all(owner),
        predicate: (q) =>
          !['version', 'impact', 'preview'].includes(String(q.queryKey[4])) &&
          !(input.kind === 'remove' && !input.id && q.queryKey[3] === work),
      })
    },
    onError: (error) => {
      if (error instanceof APIError && error.status === 412)
        void client.invalidateQueries({
          queryKey: artworkKeys.work(owner, work),
        })
    },
  })
}

function tick(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, 650)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}
type Delivery = {
  id: string
  purpose: RenderJob['purpose']
  download?: boolean
}

export function useVersionRender(work: string) {
  const [keys] = useState(() => createSubmissionIds<Delivery>())
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  return useMutation({
    ...write,
    mutationFn: async (input: Delivery) => {
      active.current?.abort()
      const controller = new AbortController()
      active.current = controller
      const { signal } = controller
      const deadline = Date.now() + 90000
      let job = await imageArtworks.render(
        work,
        input.id,
        input.purpose,
        keys.request(input),
      )
      while (job.state === 'queued' || job.state === 'running') {
        signal.throwIfAborted()
        if (Date.now() > deadline)
          throw new APIError(408, 'TIMEOUT', 'render_timeout')
        await tick(signal)
        ensureOwner(owner)
        job = await imageArtworks.poll(work, job.id, signal)
      }
      signal.throwIfAborted()
      ensureOwner(owner)
      keys.confirm(input)
      if (
        job.state !== 'ready' ||
        !job.file_id ||
        job.purpose !== input.purpose
      )
        throw new APIError(
          422,
          'RENDER_FAILED',
          job.error_code ?? 'render_failed',
        )
      if (input.download) {
        const blob = await readDocumentImage(
          { kind: 'runtime', fileId: job.file_id },
          signal,
        )
        signal.throwIfAborted()
        ensureOwner(owner)
        const link = document.createElement('a')
        link.download = 'artwork-' + input.id.slice(0, 8) + '.png'
        link.href = URL.createObjectURL(blob)
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      }
      return job.file_id
    },
    onSuccess: () =>
      client.invalidateQueries({
        queryKey: artworkKeys.work(owner, work),
        exact: true,
      }),
  })
}
