import { createStore, type StoreApi } from 'zustand/vanilla'
import type { VideoRequest } from '@/api/videos'
import { createKeptDraft } from '@/lib/kept-draft'
import { createSubmissionIds } from '@/lib/submission-ids'

export type Draft = Omit<VideoRequest, 'request_id'>

interface FilmState {
  draft: Draft
  note: string
  /** What became of the first frame chosen last from this device. */
  upload: 'idle' | 'running' | 'failed'
  sending: boolean
  /** The draft this one took the place of. */
  previous?: Snapshot
}

interface Snapshot {
  draft: Draft
  /** The film that still waited for its first frame when it was put aside. */
  uploading?: FilmDraft
}

/** The film being prepared. Its first frame is kept by the id of the file. */
interface FilmDraft {
  /** The frame it was started for. */
  readonly frame: string | null
  readonly ids: ReturnType<typeof createSubmissionIds<Draft>>
  readonly state: StoreApi<FilmState>
}

/** The draft, if there is more in it than the frame it was started for. */
export function ownWork(film: FilmDraft): Snapshot | undefined {
  const { draft, upload } = film.state.getState()
  // What arrives later is found there.
  if (upload === 'running') return { draft, uploading: film }
  return draft.prompt || (draft.frame_id && draft.frame_id !== film.frame)
    ? { draft }
    : undefined
}

/**
 * What there is to bring back once another draft takes the place of this one.
 * Without work of its own that is what this one put aside.
 */
export function leftBehind(film: FilmDraft): Snapshot | undefined {
  const { draft, previous } = film.state.getState()
  return ownWork(film) ?? previous ?? (draft.frame_id ? { draft } : undefined)
}

/**
 * A frame on its way to one draft goes on to another that has taken its content
 * over.
 */
export function takeUpload({ state }: FilmDraft, from: FilmDraft) {
  const take = ({ upload, draft }: FilmState) => {
    state.setState((old) => ({
      upload,
      ...(upload === 'idle' && {
        draft: { ...old.draft, frame_id: draft.frame_id },
      }),
    }))
    if (upload !== 'running') stop()
  }
  const stop = from.state.subscribe(take)
  take(from.state.getState())
}

function startFilm(picture: string | null, replaced?: FilmDraft): FilmDraft {
  const frame = picture && /^[a-f0-9]{32}$/.test(picture) ? picture : null
  const state = createStore<FilmState>(() => ({
    draft: {
      model_id: '',
      prompt: '',
      size: '1280x720',
      seconds: 5,
      frame_id: frame,
    },
    note: picture && !frame ? 'studio.videos.invalid' : '',
    upload: 'idle',
    sending: false,
    previous: replaced && leftBehind(replaced),
  }))
  return {
    frame,
    // Sending the replaced draft again must find the id it was sent with.
    ids: replaced?.ids ?? createSubmissionIds<Draft>(),
    state,
  }
}

export const keptFilm = createKeptDraft(startFilm)
