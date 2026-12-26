import { createFormControl } from 'react-hook-form'
import { createStore, type StoreApi } from 'zustand/vanilla'
import { createKeptDraft } from '@/lib/kept-draft'
import {
  compactParameters,
  createSubmissionKeys,
  initialDraft,
  type Draft,
} from '@/pages/images/draft'
import type { Binding } from '@/pages/images/version-binding'

/** A chosen picture on its way to the service. */
export type UploadSlot = {
  file: File
  id?: string
  failed?: boolean
}

/** The pictures of a selection, once all of them have arrived. */
export function resolveSlots(slots: UploadSlot[]) {
  const ids = slots.flatMap((slot) => (slot.id ? [slot.id] : []))
  return ids.length === slots.length ? ids : undefined
}

export const isUploading = (slots: UploadSlot[]) =>
  slots.some((slot) => !slot.id && !slot.failed)

/** Everything that goes into the form at once, or comes back into it. */
export interface Snapshot {
  binding?: Binding
  draft: Draft
  exact: boolean
  dropped?: string[]
  recipient?: string
  /** The draft that still waited for pictures when it was put aside. */
  uploading?: DrawingDraft
}

interface DrawingState {
  binding: Binding
  exact: boolean
  dropped: string[]
  recipient?: string
  message: string
  /** The size of the other mode, plain or split into layers. */
  otherSize?: string
  slots: UploadSlot[]
  sending: boolean
  /** The draft this one took the place of. */
  previous?: Snapshot
}

/**
 * The drawing being prepared. Pictures are kept by the id of the uploaded file:
 * the page that shows one takes out its object URL and gives it back itself.
 */
export interface DrawingDraft {
  /** The picture it was started for. */
  readonly reference?: string
  readonly form: ReturnType<typeof createFormControl<Draft>>
  readonly keys: ReturnType<typeof createSubmissionKeys>
  readonly state: StoreApi<DrawingState>
}

export function snapshot({ form, state }: DrawingDraft): Snapshot {
  const { binding, exact, dropped, recipient } = state.getState()
  const values = form.getValues()
  return {
    draft: structuredClone({
      ...values,
      params: compactParameters(values.params),
    }),
    exact,
    dropped,
    recipient,
    binding,
  }
}

/** The draft, if there is more in it than the picture it was started for. */
export function ownWork(drawing: DrawingDraft): Snapshot | undefined {
  const now = snapshot(drawing)
  const { prompt, params, image_ids, mask_file_id } = now.draft
  // What arrives later is found there.
  if (drawing.state.getState().slots.length)
    return { ...now, uploading: drawing }
  const pictures = image_ids.join()
  return prompt ||
    mask_file_id ||
    now.exact ||
    Object.keys(params).length ||
    (pictures && pictures !== drawing.reference)
    ? now
    : undefined
}

/**
 * What there is to bring back once another draft takes the place of this one.
 * Without work of its own that is what this one put aside.
 */
export const leftBehind = (drawing: DrawingDraft): Snapshot | undefined =>
  ownWork(drawing) ??
  drawing.state.getState().previous ??
  (drawing.form.getValues('image_ids').length ? snapshot(drawing) : undefined)

/**
 * Pictures on their way to one draft go on to another that has taken its
 * content over. Those that failed can be tried again there.
 */
export function takeUploads({ form, state }: DrawingDraft, from: DrawingDraft) {
  const take = ({ slots }: DrawingState) => {
    // Whoever has taken over from this one in turn sees the last id as well.
    state.setState({ slots })
    if (isUploading(slots)) return
    stop()
    const ids = resolveSlots(slots)
    if (!ids) return
    state.setState({ slots: [] })
    form.setValue('image_ids', [
      ...new Set([...form.getValues('image_ids'), ...ids]),
    ])
  }
  const stop = from.state.subscribe(take)
  take(from.state.getState())
}

function startDrawing(
  reference: string | null,
  replaced?: DrawingDraft,
): DrawingDraft {
  const draft = initialDraft(reference, [])
  const state = createStore<DrawingState>(() => ({
    binding: {},
    exact: false,
    dropped: [],
    message: reference && !draft.image_ids.length ? 'invalidRef' : '',
    slots: [],
    sending: false,
    previous: replaced && leftBehind(replaced),
  }))
  return {
    reference: draft.image_ids[0],
    form: createFormControl<Draft>({ defaultValues: draft }),
    // Sending the replaced draft again must find the id it was sent with.
    keys: replaced?.keys ?? createSubmissionKeys(),
    state,
  }
}

export const keptDrawing = createKeptDraft(startDrawing)
