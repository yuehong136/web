import { useCallback } from 'react'
import { useStore } from 'zustand'
import {
  reopenInDraft,
  useHomeSession,
  type HomeDraft,
  type HomeSession,
} from '../session/home-session'

type Drafts = Record<string, HomeDraft>

const updateDrafts = (
  session: HomeSession,
  update: (drafts: Drafts) => Drafts,
) => session.state.setState(({ drafts }) => ({ drafts: update(drafts) }))

/**
 * One part of the unsent work of a conversation: its text, the passage it is
 * about, or the methods chosen for it. Kept in Home's session, so it is still there after a visit
 * to another page and gone with the identity it belongs to.
 *
 * A draft is cleared only while it still holds the exact value that was
 * submitted, so text typed after an accepted send survives.
 */
export function useHomeDraft<Part extends keyof HomeDraft>(
  identity: string,
  draftKey: string,
  part: Part,
  empty: NonNullable<HomeDraft[Part]>,
) {
  type Draft = NonNullable<HomeDraft[Part]>
  const session = useHomeSession(identity)
  const draft = useStore(
    session.state,
    ({ drafts }) => (drafts[draftKey]?.[part] ?? empty) as Draft,
  )
  const setDraft = useCallback(
    (value: Draft | ((draft: Draft) => Draft)) =>
      updateDrafts(session, (drafts) => {
        const previous = (drafts[draftKey]?.[part] ?? empty) as Draft
        const next = typeof value === 'function' ? value(previous) : value
        return {
          ...drafts,
          [draftKey]: { ...drafts[draftKey], [part]: next },
        }
      }),
    [session, draftKey, part, empty],
  )
  const clearDraft = useCallback(
    (key: string, submitted: Draft) =>
      updateDrafts(session, (drafts) =>
        Object.is(drafts[key]?.[part], submitted)
          ? { ...drafts, [key]: { ...drafts[key], [part]: undefined } }
          : drafts,
      ),
    [session, part],
  )
  return { draft, setDraft, clearDraft }
}

/** Unsent Home text and its quote, kept per conversation. */
export function useHomeDrafts(identity: string, draftKey: string) {
  const session = useHomeSession(identity)
  const draft = useHomeDraft(identity, draftKey, 'text', '')
  const {
    draft: quote,
    setDraft: setQuote,
    clearDraft: clearQuote,
  } = useHomeDraft(identity, draftKey, 'quote', '')
  /** Takes a message back into the draft, ahead of what is written there. */
  const reopenMessage = useCallback(
    (message: string) =>
      updateDrafts(session, (drafts) => ({
        ...drafts,
        [draftKey]: reopenInDraft(message, drafts[draftKey]),
      })),
    [session, draftKey],
  )
  /** Carries a draft over when a new conversation receives its server id. */
  const moveDraft = useCallback(
    (from: string, to: string) =>
      updateDrafts(session, (drafts) =>
        drafts[from]?.text || drafts[from]?.quote
          ? { ...drafts, [from]: {}, [to]: drafts[from] }
          : drafts,
      ),
    [session],
  )
  return { ...draft, quote, setQuote, clearQuote, reopenMessage, moveDraft }
}
