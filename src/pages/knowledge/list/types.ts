import type { KnowledgeBase } from '@/types/api'

export type KnowledgeTimeFormat = 'detailed' | 'compact' | 'relative'

/**
 * A row of this list. Only its request asks for the document counts by parse
 * status, and a service that does not know the option leaves them out: a
 * missing count means unknown, never zero.
 */
export interface KnowledgeListItem extends KnowledgeBase {
  unstart_count?: number
  running_count?: number
  cancel_count?: number
  done_count?: number
  fail_count?: number
}

/** How the list groups the current page. */
export type KnowledgeGroupBy = 'none' | 'content' | 'permission'

export type KnowledgeGroupKey = 'all' | 'empty' | 'hasDocuments' | 'me' | 'team'

export interface QuickEditValues {
  name: string
  description: string | null
}
