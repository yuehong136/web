import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  imageLayouts,
  type LayoutDraft,
  type Decision,
  type DraftState,
  type LayoutProof,
  type BackgroundInput,
  type BackgroundQuote,
  type TemplateDesign,
  type ImageTemplate,
} from '@/api/image-layouts'
import { artworkKeys } from '@/hooks/artwork-keys'
import {
  imageOwner,
  imageGenerationKeys,
} from '@/hooks/use-image-generation-request'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useAuthStore } from '@/stores/auth'

const read = { retry: false, gcTime: 0, refetchOnWindowFocus: false } as const
const write = {
  retry: false,
  gcTime: 0,
  networkMode: 'always',
  meta: { errorFeedback: MutationErrorFeedback.Local },
} as const
type TemplateCommand =
  | { action: 'apply'; template: ImageTemplate; request: string }
  | { action: 'remove'; id: string; request: string }
  | {
      action: 'save'
      base: string
      draft?: LayoutDraft
      state: DraftState
      design: TemplateDesign
      seed: string
      request: string
    }

export function useTemplateRequests(work: string) {
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  const key = artworkKeys.templates(owner, work)
  const list = useQuery({
    ...read,
    queryKey: key,
    queryFn: ({ signal }) => imageLayouts.templates(work, signal),
  })
  const mutation = useMutation({
    ...write,
    mutationKey: [...key, 'write'],
    mutationFn: async (command: TemplateCommand) => {
      switch (command.action) {
        case 'apply':
          return {
            action: 'apply',
            draft: await imageLayouts.applyTemplate(
              work,
              command.template,
              command.request,
            ),
          } as const
        case 'remove':
          await imageLayouts.deleteTemplate(work, command.id, command.request)
          return { action: 'remove', id: command.id } as const
        case 'save': {
          const draft =
            command.draft ??
            (await imageLayouts.create(
              work,
              command.base,
              command.state,
              command.seed,
              true,
            ))
          if (owner !== imageOwner(useAuthStore.getState()))
            throw new Error('session_changed')
          return {
            action: 'save',
            template: await imageLayouts.freeze(
              work,
              draft,
              command.design,
              command.request,
            ),
          } as const
        }
      }
    },
    onSuccess: (result) => {
      if (owner !== imageOwner(useAuthStore.getState())) return
      if (result.action !== 'apply')
        client.setQueryData<ImageTemplate[]>(key, (items) => {
          if (!items) return items
          return result.action === 'save'
            ? [
                result.template,
                ...items.filter((item) => item.id !== result.template.id),
              ]
            : items.filter((item) => item.id !== result.id)
        })
    },
    onSettled: () => {
      if (owner === imageOwner(useAuthStore.getState()))
        void client.invalidateQueries({
          queryKey: artworkKeys.work(owner, work),
        })
    },
  })
  return { list, mutation, owner }
}
const listKey = (owner: string, work: string, base: string) =>
  [...artworkKeys.work(owner, work), 'drafts', base] as const

type DraftTask =
  | { action: 'get'; key: string }
  | { action: 'save'; draft: LayoutDraft; content: DraftState }
  | { action: 'create'; content: DraftState; request_id: string; fork: boolean }
  | { action: 'remove'; draft: LayoutDraft }
  | { action: 'decide'; draft: LayoutDraft; decision: Decision }
export function useDraftRequests(work: string, base: string, enabled: boolean) {
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  const key = listKey(owner, work, base)
  const list = useQuery({
    ...read,
    queryKey: key,
    enabled,
    queryFn: ({ signal }) => imageLayouts.list(work, base, signal),
  })
  const request = useMutation({
    ...write,
    mutationKey: [...key, 'write', enabled],
    mutationFn: async (task: DraftTask) => {
      switch (task.action) {
        case 'get':
          return imageLayouts.get(work, base, task.key)
        case 'create':
          return imageLayouts.create(
            work,
            base,
            task.content,
            task.request_id,
            task.fork,
          )
        case 'save':
          return imageLayouts.save(work, task.draft, task.content)
        case 'decide':
          return imageLayouts.decide(work, task.draft, task.decision)
        case 'remove':
          await imageLayouts.remove(work, task.draft)
          return null
      }
    },
    onSuccess: (row, task) => {
      if (owner !== imageOwner(useAuthStore.getState())) return
      if (task.action === 'remove' || task.action === 'decide')
        void client.invalidateQueries({
          queryKey: imageGenerationKeys.gallery(owner),
        })
      if (row) {
        client.setQueryData<Awaited<ReturnType<typeof imageLayouts.list>>>(
          key,
          (old) => {
            if (!old) return old
            const { id, revision, updated_at } = row
            return [
              { id, revision, updated_at },
              ...old.filter((item) => item.id !== id),
            ]
          },
        )
      } else if (task.action === 'remove')
        void client.invalidateQueries({ queryKey: key })
    },
    onError: () => {
      if (owner === imageOwner(useAuthStore.getState()))
        void client.invalidateQueries({ queryKey: key })
    },
  })
  return { owner, list, request }
}

export function useLayoutProof(
  work: string,
  draft: LayoutDraft | undefined,
  enabled: boolean,
  candidate?: string,
) {
  const owner = useAuthStore(imageOwner)
  return useQuery({
    ...read,
    queryKey: [
      ...artworkKeys.work(owner, work),
      'proof',
      draft?.id,
      draft?.revision,
      candidate,
    ],
    queryFn: ({ signal }) =>
      imageLayouts.proof(work, draft!, candidate, signal),
    enabled: !!draft && enabled,
    placeholderData: (previous, query) => {
      const key = query?.queryKey
      return key &&
        key[1] === owner &&
        key[3] === work &&
        key[5] === draft?.id &&
        key[7] === candidate
        ? previous
        : undefined
    },
    staleTime: Infinity,
  })
}

export function useCandidateStatus(
  work: string,
  draft: LayoutDraft | undefined,
  refresh: number,
) {
  const owner = useAuthStore(imageOwner)
  return useQuery({
    ...read,
    queryKey: [
      ...artworkKeys.work(owner, work),
      'candidate',
      draft?.id,
      draft?.revision,
      refresh,
    ],
    queryFn: ({ signal }) =>
      imageLayouts.get(work, draft!.base_version_id, draft!.id, signal),
    enabled: !!draft,
    refetchInterval: (query) => {
      const candidate = query.state.data?.candidate
      return (candidate?.state === 'queued' ||
        candidate?.state === 'running') &&
        !query.state.error
        ? 2400
        : false
    },
  })
}

type Approval = {
  draft: LayoutDraft
  input: BackgroundInput
  offer: BackgroundQuote
  request_id: string
}
export function useBackgroundRequests(work: string) {
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  const quote = useMutation({
    ...write,
    mutationFn: ({
      draft,
      input,
    }: {
      draft: LayoutDraft
      input: BackgroundInput
    }) => imageLayouts.quote(work, draft, input),
  })
  const approve = useMutation({
    ...write,
    mutationFn: ({ draft, input, offer, request_id }: Approval) =>
      imageLayouts.approve(work, draft, input, offer, request_id),
    onSettled: () =>
      void client.invalidateQueries({
        queryKey: imageGenerationKeys.gallery(owner),
      }),
  })
  return { quote, approve }
}

export function useDeliveryRequests(work: string) {
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  const publish = useMutation({
    ...write,
    mutationFn: (args: {
      draft: LayoutDraft
      review: LayoutProof
      request_id: string
    }) => imageLayouts.derive(work, args.draft, args.review, args.request_id),
    onSuccess: () => {
      void client.invalidateQueries({
        queryKey: artworkKeys.all(owner),
        predicate: ({ queryKey: key }) =>
          key[2] === 'list' ||
          (key[2] === 'detail' &&
            key[3] === work &&
            (key.length === 4 || key[4] === 'versions')),
      })
    },
  })
  const pack = useMutation({
    ...write,
    mutationFn: (ids: string[]) => imageLayouts.pack(work, ids),
  })
  return { publish, pack }
}
