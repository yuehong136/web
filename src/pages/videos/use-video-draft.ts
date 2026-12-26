import { useEffect, useRef } from 'react'
import { useStore } from 'zustand'
import { APIError } from '@/api/client'
import type { TenantModel } from '@/api/llm-provider-types'
import { supportsVideo, videoSizes, type VideoJob } from '@/api/videos'
import { useDocumentImage } from '@/hooks/use-document-image'
import { useTenantModels } from '@/hooks/use-model-provider-request'
import { useCreateVideo } from '@/hooks/use-video-request'
import {
  keptFilm,
  leftBehind,
  ownWork,
  takeUpload,
  type Draft,
} from './film-draft'

function feedback(error: unknown) {
  if (error instanceof APIError) {
    switch (error.status) {
      case 409:
        return 'studio.videos.conflict'
      case 413:
        return 'studio.videos.invalid'
      case 422:
        return 'studio.videos.check'
      case 404:
        return 'studio.videos.changed'
      case 429:
        return 'studio.videos.queueFull'
    }
  }
  return 'studio.videos.unconfirmed'
}

const withModel = (draft: Draft, model?: TenantModel): Draft =>
  draft.model_id || !model
    ? draft
    : { ...draft, model_id: model.id, size: videoSizes(model)[0] }

/** The form for the next film, which an earlier film can fill in. */
export function useVideoDraft({
  frame,
  inFlight,
  checking,
}: {
  frame: string | null
  inFlight: VideoJob[]
  checking: boolean
}) {
  const inventory = useTenantModels()
  const models = inventory.data?.filter(supportsVideo) ?? []
  const film = keptFilm.use(frame)
  const { draft: kept, note, previous, upload, sending } = useStore(film.state)
  const set = film.state.setState
  const promptRef = useRef<HTMLTextAreaElement>(null)
  const create = useCreateVideo()
  const first = models[0]
  const draft = withModel(kept, first)
  // Pin the first choice once even if the inventory arrives after mount.
  useEffect(() => {
    if (first && !kept.model_id)
      set((old) => ({ draft: withModel(old.draft, first) }))
  }, [first, kept.model_id, set])
  const picture = useDocumentImage(
    draft.frame_id ? { kind: 'runtime', fileId: draft.frame_id } : null,
  )
  const model = models.find((item) => item.id === draft.model_id)
  const sizes = videoSizes(model)
  const disabled = upload === 'running' || sending
  // A reload must not turn an active render or copy retry into a second purchase.
  const duplicate = inFlight.find(
    (job) =>
      job.model_id === draft.model_id &&
      job.frame_id === draft.frame_id &&
      job.prompt === draft.prompt.trim() &&
      job.seconds === draft.seconds &&
      job.size === draft.size,
  )
  const canSubmit =
    !checking &&
    !duplicate &&
    !!model &&
    sizes.includes(draft.size) &&
    !inventory.isError &&
    !disabled &&
    !!draft.prompt.trim() &&
    (!draft.frame_id || !!picture.objectUrl)
  const change = (patch: Partial<Draft>) =>
    set((old) => ({ draft: { ...old.draft, ...patch }, note: '' }))
  const load = (
    next: Draft,
    previous: ReturnType<typeof leftBehind>,
    note = '',
  ) => {
    set({ draft: next, previous, note, upload: 'idle' })
    requestAnimationFrame(() => promptRef.current?.focus())
  }
  const send = async () => {
    if (!canSubmit || film.state.getState().sending) return
    const input = { ...draft, prompt: draft.prompt.trim() }
    // The outcome is noted on the draft, also when the page is gone by then.
    set({ sending: true, note: '' })
    try {
      await create.mutateAsync({
        ...input,
        request_id: film.ids.request(input),
      })
      film.ids.confirm(input)
      set({ note: 'studio.videos.received' })
    } catch (error) {
      set({ note: feedback(error) })
    } finally {
      set({ sending: false })
    }
  }
  return {
    inventory,
    models,
    model,
    sizes,
    draft,
    change,
    note,
    duplicate,
    disabled,
    upload,
    setUpload: (upload: 'idle' | 'running' | 'failed') => set({ upload }),
    promptRef,
    canSubmit,
    send,
    sending,
    /** Fills the form with the settings of a film. Nothing is submitted. */
    reuse: ({ model_id, prompt, size, seconds, frame_id }: VideoJob) =>
      load(
        // Submission ids go by the serialised draft: keep the order of its keys.
        { model_id, prompt, size, seconds, frame_id },
        leftBehind(film),
        'studio.videos.reused',
      ),
    /** The two change places: what was written since can come back as well. */
    restore:
      previous &&
      (() => {
        const from = previous.uploading
        const elsewhere = from && from !== film
        load(
          elsewhere ? from.state.getState().draft : previous.draft,
          ownWork(film),
        )
        if (elsewhere) takeUpload(film, from)
      }),
  }
}

export type VideoDraft = ReturnType<typeof useVideoDraft>
