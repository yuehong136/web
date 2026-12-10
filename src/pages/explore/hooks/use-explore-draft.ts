import {
  useChatDraft,
  useChatDraftText,
  type ChatDraft,
} from '@/lib/chat/draft-store'

export type ExploreDraft = ChatDraft

/**
 * The text in Explore's composer. Besides what `useChatDraft` says, a render
 * of this page hands the sidebar to the shell again, which makes React look
 * through the whole thread for readers of the shell's navigation.
 */
export const useExploreDraft = useChatDraft

/** For the composer: the only reader that follows the text. */
export const useExploreDraftText = useChatDraftText
