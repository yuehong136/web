import type { ReferenceChunk } from '@/utils/reference-replacer'

/** The number a citation pill shows for this chunk (1-based). */
export function getCitationNumber(
  chunk: ReferenceChunk,
  references: ReferenceChunk[],
): number {
  return chunk.reference_index ?? references.indexOf(chunk) + 1
}

/**
 * Whether the answer cites this chunk. A caller that lists no citations means
 * all of them; `undefined` is the result while they are not known yet.
 */
export function isCitedChunk(
  chunk: ReferenceChunk,
  cited: ReferenceChunk[] | null | undefined,
): boolean | undefined {
  return cited === null ? undefined : !cited || cited.includes(chunk)
}

/** Short file-type badge: the document extension, or WEB for web results. */
export function getSourceBadge(chunk: ReferenceChunk): string {
  const extension = chunk.document_name?.match(/\.([a-z0-9]{1,5})$/i)?.[1]
  if (extension) return extension.toUpperCase()
  if (isWebSource(chunk)) return 'WEB'
  return chunk.doc_type === 'image' ? 'IMG' : 'DOC'
}

/** A web search result: no knowledge base, only a page URL. */
export function isWebSource(chunk: ReferenceChunk): boolean {
  return !chunk.dataset_id && Boolean(chunk.url)
}

/** The document name without its file extension, for compact chips. */
export function getSourceTitle(name: string): string {
  return name.replace(/\.[a-z0-9]{1,5}$/i, '') || name
}

/** The citation ids a marker carries: `"3"` or a grouped `"1,2,5"`. */
export function parseCitationIds(text: string): string[] | null {
  const trimmed = text.trim()
  return /^\d+(?:,\d+)*$/.test(trimmed) ? trimmed.split(',') : null
}
