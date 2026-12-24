import { useMemo } from 'react'
import type { DialogConversationSummary } from '@/api/conversation'
import { chatKeys, useConversationPages } from '@/hooks/use-chat-request'

/**
 * ExplorePage 话题列表，按页加载（key 走 chatKeys.dialogConversations）。
 *
 * The open conversation stays in the list when its page has not been loaded;
 * the page already holds its detail, so nothing more is asked for.
 */
export function useDialogConversations(
  selectedApp: string,
  enabled: boolean,
  open: { id?: string; name?: string; update_time?: number } | null,
) {
  const { loaded, isLoaded, ...list } = useConversationPages(
    chatKeys.dialogConversations(selectedApp),
    selectedApp,
    { enabled, retry: 1 },
  )
  const { id, name, update_time = 0 } = open ?? {}
  const conversations = useMemo<DialogConversationSummary[]>(
    () =>
      isLoaded && id && !loaded.some((item) => item.id === id)
        ? [...loaded, { id, name, update_time }]
        : loaded,
    [id, isLoaded, loaded, name, update_time],
  )
  return { ...list, conversations }
}
