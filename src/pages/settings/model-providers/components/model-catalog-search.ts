import type { CatalogModel } from '@/api/llm-provider-types'
import { modelCapabilityKind } from '@/components/models/model-capabilities'

/** Capabilities in the order the provider page lists them; tool calling last. */
const CAPABILITY_ORDER = [
  'chat',
  'embedding',
  'rerank',
  'tts',
  'speech2text',
  'image2text',
  'ocr',
  'image_generation',
  'video_generation',
  'tools',
]
const capabilityRank = (capability: string) => {
  const rank = CAPABILITY_ORDER.indexOf(capability)
  return rank < 0 ? CAPABILITY_ORDER.length : rank
}

/**
 * What a model or one provider's preset can do: its types under their
 * capability names, then tool calling. Types the app has no name for keep
 * their own spelling, after the known ones.
 */
export function catalogCapabilities(
  types: readonly string[],
  tools = false,
): string[] {
  const capabilities = new Set(
    types.map((type) => modelCapabilityKind(type) ?? type),
  )
  if (tools) capabilities.add('tools')
  return [...capabilities].sort((a, b) => capabilityRank(a) - capabilityRank(b))
}

const rowCapabilities = (row: CatalogModel) =>
  catalogCapabilities(row.model_types, row.is_tools)

/**
 * Case, width and punctuation do not count, so "gpt-6.2", "GPT 6.2" and
 * "gpt62" all find gpt-6.2-sol. Same normalization as Dify's model selector
 * (web/app/components/header/account-setting/model-provider-page/model-selector/model-search.ts).
 */
export const normalizeCatalogText = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{Letter}\p{Number}]+/gu, '')

export interface CatalogMatch {
  row: CatalogModel
  /** The spelling that matched better than the row's name, shown under it. */
  spelling?: string
}

const spellings = (row: CatalogModel) => [
  ...new Set([
    row.name,
    ...row.alias,
    ...(row.providers ?? []).map((offer) => offer.model_name),
  ]),
]

/**
 * Every whitespace-separated term must appear in a spelling, a provider, a
 * type or a capability name of the row, as in models.dev's search, so
 * "sol 6.2", "openai 6.2" and "视觉" match too. Rows whose spelling equals the
 * whole query come first, then prefixes, then the rest; ties keep the
 * catalog's order.
 */
export function searchCatalog(
  rows: readonly CatalogModel[],
  query: string,
  capabilityName: (capability: string) => string = (capability) => capability,
): CatalogMatch[] {
  const terms = query.split(/\s+/).map(normalizeCatalogText).filter(Boolean)
  if (!terms.length) return rows.map((row) => ({ row }))
  const whole = terms.join('')
  const ranked: (CatalogMatch & { rank: number })[] = []
  for (const row of rows) {
    const names = spellings(row)
    const normalized = names.map(normalizeCatalogText)
    const fields = [
      ...normalized,
      ...(row.providers ?? []).map((offer) =>
        normalizeCatalogText(offer.provider_name),
      ),
      ...((row.providers ?? []).some((offer) => offer.provider_name === 'Kling')
        ? ['可灵']
        : []),
      ...row.model_types.map(normalizeCatalogText),
      ...rowCapabilities(row).map((capability) =>
        normalizeCatalogText(capabilityName(capability)),
      ),
    ]
    if (!terms.every((term) => fields.some((field) => field.includes(term))))
      continue
    const ranks: number[] = normalized.map((name) =>
      name === whole
        ? 0
        : name.startsWith(whole)
          ? 1
          : name.includes(whole)
            ? 2
            : 3,
    )
    const rank = Math.min(...ranks)
    ranked.push({
      row,
      rank,
      spelling: rank < ranks[0] ? names[ranks.indexOf(rank)] : undefined,
    })
  }
  // Array.prototype.sort is stable, so equal ranks keep the catalog's order.
  return ranked
    .sort((a, b) => a.rank - b.rank)
    .map(({ row, spelling }) => ({ row, spelling }))
}

/** Provider names in catalog order; a provider's regions count once. */
export const providerNames = (row: CatalogModel) => [
  ...new Set((row.providers ?? []).map((offer) => offer.provider_name)),
]

/** How many matches have each capability, in capability order. */
export function capabilityCounts(matches: readonly CatalogMatch[]) {
  const counts = new Map<string, number>()
  for (const { row } of matches)
    for (const capability of rowCapabilities(row))
      counts.set(capability, (counts.get(capability) ?? 0) + 1)
  return new Map(
    [...counts].sort(([a], [b]) => capabilityRank(a) - capabilityRank(b)),
  )
}

/** Matches with every selected capability, as the provider page filters. */
export const withCapabilities = (
  matches: readonly CatalogMatch[],
  selected: readonly string[],
) =>
  matches.filter(({ row }) => {
    const capabilities = rowCapabilities(row)
    return selected.every((capability) => capabilities.includes(capability))
  })
