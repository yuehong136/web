import { hashKey } from '@tanstack/react-query'

type Fields = Record<string, unknown>

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The same data, whatever the order of its keys. */
export const sameContent = (left: unknown, right: unknown) =>
  hashKey([left]) === hashKey([right])

/**
 * Brings a form up to date with a newer saved version: what the user changed
 * since `base` stays, everything else takes the value of `next`. Lists count
 * as one value.
 */
export function rebaseEdits<T>(current: T, base: T, next: T): T {
  if (sameContent(current, base)) return next
  if (!isFields(current) || !isFields(next)) return current
  const before: Fields = isFields(base) ? base : {}
  const merged: Fields = {}
  for (const key of new Set([...Object.keys(next), ...Object.keys(current)])) {
    const value = rebaseEdits(current[key], before[key], next[key])
    if (value !== undefined) merged[key] = value
  }
  return merged as T
}
