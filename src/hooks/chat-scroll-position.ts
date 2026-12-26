/**
 * Where a reader left a chat log, in terms of its rows: a pixel offset means
 * nothing once rows above it have been laid out again.
 */
export interface ChatScrollPosition {
  /** The newest question then. A newer one is placed as usual instead. */
  anchorKey?: string | number | null
  /** At the newest question, at the latest message, or somewhere in between. */
  at: 'anchor' | 'follow' | 'read'
  /** A row in view, and its top relative to the top of the view. */
  row?: { id: string; offset: number }
}

export interface ChatScrollMemory {
  read: () => ChatScrollPosition | null
  write: (position: ChatScrollPosition) => void
}

const topOf = (container: HTMLElement, row: HTMLElement) =>
  row.getBoundingClientRect().top - container.getBoundingClientRect().top

/**
 * A message row to find the place by: the first that starts in the view, or
 * else the long one that fills it. What is above a row can still change its
 * height; that a row starts here stays true.
 */
export function rowInView(container: HTMLElement): ChatScrollPosition['row'] {
  const view = container.getBoundingClientRect()
  let filling: ChatScrollPosition['row']
  for (const row of container.querySelectorAll<HTMLElement>(
    '[data-message-id]',
  )) {
    const { top, bottom } = row.getBoundingClientRect()
    if (bottom <= view.top) continue
    if (top >= view.bottom) break
    const found = { id: row.dataset.messageId!, offset: top - view.top }
    if (found.offset >= 0) return found
    filling ??= found
  }
  return filling
}

/** The scroll offset that puts the row back; null when it is not there. */
export function scrollTopOfRow(
  container: HTMLElement,
  { id, offset }: NonNullable<ChatScrollPosition['row']>,
): number | null {
  const row = [
    ...container.querySelectorAll<HTMLElement>('[data-message-id]'),
  ].find((element) => element.dataset.messageId === id)
  return row
    ? Math.max(0, topOf(container, row) + container.scrollTop - offset)
    : null
}
