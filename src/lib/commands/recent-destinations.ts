import { createRecents } from '@/stores/recents'

/**
 * What the command palette offers before anything is typed: paths of workspace
 * and settings pages and ids of commands. More than it shows, because the page
 * one is on is left out of its list.
 */
export const recentDestinations = createRecents<string>({
  name: 'command-recent-destinations',
  limit: 8,
})
