import { getCitationNumber } from '@/components/chat/citation-utils'
import type { DocAgg } from '@/types/search'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import {
  findAllReferenceMatches,
  getChunkByRefId,
} from '@/utils/reference-utils'

export interface SearchPassage {
  chunk: ReferenceChunk
  /** The number it has in the answer; none when the answer does not cite it. */
  number?: number
  /** The text with the matched words marked, which only the search returns. */
  highlight?: string
}

/** The passages of one round, each once, for the answer, the list and the panel alike. */
export interface SearchEvidence {
  /** The answer's own list first, so its citation numbers stay positions in it. */
  references: ReferenceChunk[]
  /** In the order the answer cites them. */
  cited: ReferenceChunk[]
  /** The cited ones by number, then the others as the search ranked them. */
  passages: SearchPassage[]
  /** The answer is there with its sources: a passage without a number is not cited. */
  settled: boolean
}

/**
 * The answer and the passage list come from two retrievals, so either can hold
 * a passage the other lacks. `answer` is null until its sources are known.
 */
export function collectEvidence(
  answer: string | null,
  answerReferences: ReferenceChunk[],
  hits: ReferenceChunk[],
): SearchEvidence {
  const markers = answer ? findAllReferenceMatches(answer) : []
  const cited = new Set(
    markers.flatMap(({ id }) => getChunkByRefId(id, answerReferences) ?? []),
  )
  const byId = (chunks: ReferenceChunk[]) =>
    new Map(
      chunks
        .filter(({ id }) => id !== '')
        .map((chunk) => [`${chunk.id}`, chunk]),
    )
  const own = byId(answerReferences)
  const found = byId(hits)
  const references = [
    ...answerReferences,
    ...hits.filter(({ id }) => !own.has(`${id}`)),
  ]
  const passage = (chunk: ReferenceChunk): SearchPassage => ({
    chunk,
    number: cited.has(chunk) ? getCitationNumber(chunk, references) : undefined,
    highlight: chunk.highlight ?? found.get(`${chunk.id}`)?.highlight,
  })
  const ranked = new Set([
    ...hits.map((hit) => own.get(`${hit.id}`) ?? hit),
    ...answerReferences,
  ])
  return {
    references,
    cited: [...cited],
    passages: [
      ...[...cited].map(passage).sort((a, b) => a.number! - b.number!),
      ...[...ranked].filter((chunk) => !cited.has(chunk)).map(passage),
    ],
    // Markers without a list to look them up in leave the question open.
    settled:
      answer !== null && (answerReferences.length > 0 || !markers.length),
  }
}

/** For the panel: null until an answer has settled what is cited. */
export const knownCitations = ({ cited, settled }: SearchEvidence) =>
  settled ? cited : null

/**
 * The documents a round can be narrowed to. A document only the answer drew
 * on is added, or choosing any other one would drop its passages unasked.
 */
export function withEvidenceDocuments(
  documents: DocAgg[],
  references: ReferenceChunk[],
): DocAgg[] {
  const known = new Set(documents.map(({ doc_id }) => doc_id))
  const added = new Map<string, DocAgg>()
  for (const { document_id: id, document_name: name = '' } of references) {
    if (!id || known.has(id)) continue
    const count = (added.get(id)?.count ?? 0) + 1
    added.set(id, { doc_id: id, doc_name: name, count })
  }
  return added.size ? [...documents, ...added.values()] : documents
}
