import { useCallback, useState } from 'react'
import { sameContent } from '@/lib/rebase-edits'
import type { ChunkData } from './types'

type Row = { name: string; weight: string }

export function useTagWeights(chunk?: ChunkData | null) {
  const [draft, change] = useState<Row[] | null>(null)
  const resetWeights = useCallback(() => change(null), [])
  const original = chunk?.tag_feas ?? {}
  const saved = Object.entries(original).map(([name, weight]) => ({
    name,
    weight: String(weight),
  }))
  const rows = draft ?? saved
  const changed = draft !== null && !sameContent(draft, saved)
  const entries = rows.map(
    (row) => [row.name.trim(), Number(row.weight)] as const,
  )
  const names = entries.map(([name]) => name)
  const valid =
    names.length === new Set(names).size &&
    entries.every(
      ([name, weight]) => name && Number.isFinite(weight) && weight > 0,
    )
  // Keyword-only tags are independent of the scored map. Leave both fields
  // untouched on unrelated edits, even when old records had invalid weights.
  const untouched = (chunk?.tag_kwd ?? []).filter(
    (tag) => !Object.hasOwn(original, tag),
  )
  const payload = !draft
    ? {}
    : valid
      ? {
          tag_feas: Object.fromEntries(entries),
          tag_kwd: Array.from(new Set([...untouched, ...names])),
        }
      : null
  return { fields: { rows, change, valid }, resetWeights, payload, changed }
}
export type TagWeightFields = ReturnType<typeof useTagWeights>['fields']
