import type { Operator } from '../../constant'

export interface PickerOperator {
  operator: Operator
  name: string
  description: string
  /** The English name, when the interface is in another language. */
  defaultName?: string
  keywords?: readonly string[]
  /** Why it cannot be added at this place. */
  blocked?: string
}

const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase()

/** 0 is the best match. Infinity is none. */
function rankTerm(
  { name, defaultName, operator, description, keywords = [] }: PickerOperator,
  term: string,
) {
  const names = [name, defaultName ?? '', operator].map(normalize)
  const aliases = keywords.map(normalize)
  const starts = (text: string) =>
    text.split(/\s+/).some((word) => word.startsWith(term))
  if (names.includes(term)) return 0
  if (names.some(starts) || aliases.includes(term)) return 1
  if (names.some((text) => text.includes(term)) || aliases.some(starts))
    return 2
  if (aliases.some((alias) => alias.includes(term))) return 3
  return normalize(description).includes(term) ? 4 : Infinity
}

/**
 * The operators that match every word of the query, best match first, so that
 * Enter picks what was most likely meant. One that cannot be added comes after
 * equally good ones only: typing its name has to lead to the reason, not to
 * something else. Groups stay together and follow their best match. Without a
 * query the groups stay as they are.
 */
export function searchOperators<Group extends { items: PickerOperator[] }>(
  groups: Group[],
  query: string,
): Group[] {
  const phrase = normalize(query).trim()
  if (!phrase) return groups
  const terms = phrase.split(/\s+/)
  const rank = (item: PickerOperator) => {
    const match = Math.min(
      rankTerm(item, phrase),
      Math.max(...terms.map((term) => rankTerm(item, term))),
    )
    return item.blocked ? match + 0.5 : match
  }
  return groups
    .flatMap((group) => {
      const matches = group.items
        .map((item) => ({ item, rank: rank(item) }))
        .filter((match) => match.rank < Infinity)
        .sort((a, b) => a.rank - b.rank)
      return matches.length
        ? [
            {
              rank: matches[0].rank,
              group: { ...group, items: matches.map(({ item }) => item) },
            },
          ]
        : []
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ group }) => group)
}
