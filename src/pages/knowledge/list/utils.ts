import {
  formatRelativeTime,
  formatTimestamp,
  formatTimestampCompact,
  formatTimestampDetailed,
} from '@/lib/utils'
import { getCurrentLanguage } from '@/locales/i18n'
import type { KnowledgeBase } from '@/types/api'
import type {
  KnowledgeGroupBy,
  KnowledgeGroupKey,
  KnowledgeListItem,
  KnowledgeTimeFormat,
} from './types'

const DAY_MS = 24 * 60 * 60 * 1000

/** A list says "2 months ago" too; the exact time is in the title. */
const formatAge = (timestamp: number) => {
  const days = Math.floor((Date.now() - timestamp) / DAY_MS)
  if (!(days >= 30)) return formatRelativeTime(timestamp)
  const format = new Intl.RelativeTimeFormat(getCurrentLanguage())
  return days < 365
    ? format.format(-Math.floor(days / 30), 'month')
    : format.format(-Math.floor(days / 365), 'year')
}

export const formatKnowledgeTime = (
  timestamp: number,
  format: KnowledgeTimeFormat,
) => {
  switch (format) {
    case 'detailed':
      return formatTimestampDetailed(timestamp)
    case 'compact':
      return formatTimestampCompact(timestamp)
    case 'relative':
      return formatAge(timestamp)
    default:
      return formatTimestamp(timestamp)
  }
}

export const getKnowledgeVisibility = (
  knowledgeBase: Pick<KnowledgeBase, 'permission'>,
): 'me' | 'team' => (knowledgeBase.permission === 'team' ? 'team' : 'me')

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0

export interface ParsingHealth {
  done: number
  running: number
  failed: number
  /** Not started or cancelled. */
  waiting: number
  total: number
}

/** Null when all is well, nothing has started, or the counts are unknown. */
export const getParsingHealth = ({
  done_count: done,
  running_count: running,
  fail_count: failed,
  unstart_count: unstarted,
  cancel_count: cancelled,
}: KnowledgeListItem): ParsingHealth | null => {
  if (
    !isCount(done) ||
    !isCount(running) ||
    !isCount(failed) ||
    !isCount(unstarted) ||
    !isCount(cancelled) ||
    running + failed === 0
  )
    return null
  const waiting = unstarted + cancelled
  return {
    done,
    running,
    failed,
    waiting,
    total: done + running + failed + waiting,
  }
}

export const isAnyParsing = (knowledgeBases: KnowledgeListItem[]) =>
  knowledgeBases.some((item) => getParsingHealth(item)?.running)

const groupKey = (
  knowledgeBase: KnowledgeBase,
  groupBy: KnowledgeGroupBy,
): KnowledgeGroupKey => {
  if (groupBy === 'content')
    return (knowledgeBase.doc_num || 0) > 0 ? 'hasDocuments' : 'empty'
  if (groupBy === 'permission') return getKnowledgeVisibility(knowledgeBase)
  return 'all'
}

/* Bases that need attention (no documents yet) come first. */
const GROUP_ORDER: Record<KnowledgeGroupBy, KnowledgeGroupKey[]> = {
  none: ['all'],
  content: ['empty', 'hasDocuments'],
  permission: ['me', 'team'],
}

export interface KnowledgeGroup {
  key: KnowledgeGroupKey
  items: KnowledgeBase[]
}

/**
 * Groups the loaded page, keeping the server order inside each group and
 * dropping empty groups. `none` returns one `all` group.
 */
export const groupKnowledgeBases = (
  knowledgeBases: KnowledgeBase[],
  groupBy: KnowledgeGroupBy,
): KnowledgeGroup[] => {
  const buckets = new Map<KnowledgeGroupKey, KnowledgeBase[]>()
  for (const knowledgeBase of knowledgeBases) {
    const key = groupKey(knowledgeBase, groupBy)
    buckets.set(key, [...(buckets.get(key) ?? []), knowledgeBase])
  }
  return GROUP_ORDER[groupBy]
    .filter((key) => buckets.has(key))
    .map((key) => ({ key, items: buckets.get(key)! }))
}

/**
 * Figures for the loaded page only. The list API has no all-bases document or
 * chunk totals, so these sit by the pager and say "this page".
 */
export const getKnowledgePageStats = (knowledgeBases: KnowledgeBase[]) => ({
  knowledgeBases: knowledgeBases.length,
  documents: knowledgeBases.reduce(
    (sum, knowledgeBase) => sum + (knowledgeBase.doc_num || 0),
    0,
  ),
  chunks: knowledgeBases.reduce(
    (sum, knowledgeBase) => sum + (knowledgeBase.chunk_num || 0),
    0,
  ),
})
