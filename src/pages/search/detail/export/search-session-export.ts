import { getCitationNumber } from '@/components/chat/citation-utils'
import type { SearchTurn } from '@/types/search'
import {
  findAllReferenceMatches,
  getChunkByRefId,
  withoutPartialCitation,
} from '@/utils/reference-utils'
import { extractThinkContent } from '@/utils/think-utils'
import {
  answerToMarkdown,
  blockSchemes,
  escapeMarkdown,
} from './answer-markdown'

type ExportableSearchTurn = Readonly<
  Pick<
    SearchTurn,
    'query' | 'summary' | 'summaryReferences' | 'relatedQuestions'
  >
>

export interface SearchSessionExportCopy {
  exportedAt: string
  round: (index: number) => string
  question: string
  answer: string
  relatedQuestions: string
  noSummary: string
  sources: string
  untitled: string
}

export interface SearchSessionExportInput {
  appName: string
  turns: readonly ExportableSearchTurn[]
  copy: SearchSessionExportCopy
  now?: Date
}

export interface SearchSessionDownload {
  content: string
  filename: string
}

const WINDOWS_RESERVED_FILENAME =
  /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i
const MAX_FILENAME_BYTES = 255

const normalizeText = (value: string): string =>
  value.replace(/\r\n?/g, '\n').trim()

const isUnsafeFilenameCharacter = (character: string): boolean => {
  const codePoint = character.codePointAt(0) ?? 0
  return (
    codePoint <= 0x1f || codePoint === 0x7f || '<>:"/\\|?*'.includes(character)
  )
}

const truncateUtf8 = (value: string, maxBytes: number): string => {
  const encoder = new TextEncoder()
  let result = ''

  for (const character of value) {
    if (encoder.encode(result + character).byteLength > maxBytes) break
    result += character
  }

  return result
}

/** A question or a name: plain text on both sides, whatever it looks like. */
const plainText = (value: string): string =>
  escapeMarkdown(blockSchemes(normalizeText(value)))

/** The same where lines begin: a dash or a number there would start a list, and
 * a line of dashes would make a heading of the one above. */
const plainLines = (value: string): string =>
  plainText(value).replace(
    /^[^\S\n]*(?:([-+=])|(\d{1,9})(?=[.)]))?/gm,
    (_match, sign?: string, number?: string) =>
      sign ? `\\${sign}` : number ? `${number}\\` : '',
  )

/** The documents an answer cites, each with the numbers it has in the text. */
function citedDocuments(
  answer: string,
  references: SearchTurn['summaryReferences'],
  untitled: string,
): string[] {
  const chunks = new Set(
    findAllReferenceMatches(answer).flatMap(
      ({ id }) => getChunkByRefId(id, references) ?? [],
    ),
  )
  const documents = new Map<string, { name: string; numbers: number[] }>()
  for (const [number, chunk] of [...chunks]
    .map((chunk) => [getCitationNumber(chunk, references), chunk] as const)
    .sort(([left], [right]) => left - right)) {
    const name = chunk.document_name?.replace(/\s+/g, ' ').trim() || untitled
    const key = chunk.document_id || name
    const document = documents.get(key) ?? { name, numbers: [] }
    document.numbers.push(number)
    documents.set(key, document)
  }
  return [...documents.values()].map(
    ({ name, numbers }) =>
      `- ${numbers.map((number) => `[${number}]`).join(' ')} ${plainText(name)}`,
  )
}

export const buildSearchSessionFilename = (
  appName: string,
  now: Date = new Date(),
): string => {
  let stem = Array.from(appName.normalize('NFKC'))
    .map((character) =>
      isUnsafeFilenameCharacter(character) ? '-' : character,
    )
    .join('')
    .replace(/-+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s-]+|[.\s-]+$/g, '')
    .trim()

  if (!stem) stem = 'search-session'
  if (WINDOWS_RESERVED_FILENAME.test(stem)) stem = `search-${stem}`

  const date = Number.isNaN(now.getTime())
    ? 'export'
    : now.toISOString().slice(0, 10)
  const suffix = `-${date}.md`
  stem = truncateUtf8(
    Array.from(stem).slice(0, 64).join(''),
    MAX_FILENAME_BYTES - new TextEncoder().encode(suffix).byteLength,
  ).replace(/[.\s-]+$/g, '')

  return `${stem || 'search-session'}${suffix}`
}

/**
 * The export contract is deliberately allowlisted: questions, the visible
 * answers, related questions, and the names of the documents an answer cites.
 * A name appears only next to the number of a citation the reader sees; other
 * documents found for the round stay out. Internal turn IDs, knowledge,
 * document and chunk IDs, passages, thinking and error details are read by
 * nothing here and therefore cannot leak by object spread.
 */
export const buildSearchSessionMarkdown = ({
  appName,
  turns,
  copy,
}: SearchSessionExportInput): string => {
  const parts = [`# ${plainText(appName)}`, copy.exportedAt]
  const sources: string[] = []

  turns.forEach((turn, index) => {
    const round = plainText(copy.round(index + 1))
    const references = turn.summaryReferences
    const answer = withoutPartialCitation(
      extractThinkContent(turn.summary).mainContent,
    ).trim()

    parts.push(
      `## ${round}`,
      `### ${plainText(copy.question)}`,
      plainLines(turn.query),
      `### ${plainText(copy.answer)}`,
      answer
        ? // The number the page shows, also where it has no source to open.
          answerToMarkdown(answer, 4, (id) => {
            const chunk = getChunkByRefId(id, references)
            return chunk ? getCitationNumber(chunk, references) : Number(id) + 1
          })
        : plainText(copy.noSummary),
    )

    const relatedQuestions = turn.relatedQuestions
      .map((question) => plainLines(question.replace(/\s+/g, ' ')))
      .filter(Boolean)
    if (relatedQuestions.length)
      parts.push(
        `### ${plainText(copy.relatedQuestions)}`,
        relatedQuestions.map((question) => `- ${question}`).join('\n'),
      )

    const documents = citedDocuments(answer, references, copy.untitled)
    if (documents.length) {
      // Every round counts its citations from its own list.
      if (turns.length > 1) sources.push(`### ${round}`)
      sources.push(documents.join('\n'))
    }
  })

  if (sources.length) parts.push(`## ${plainText(copy.sources)}`, ...sources)
  return `${parts.join('\n\n')}\n`
}

export const downloadSearchSessionMarkdown = (
  input: SearchSessionExportInput,
): SearchSessionDownload => {
  const content = buildSearchSessionMarkdown(input)
  const filename = buildSearchSessionFilename(input.appName, input.now)
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')

  try {
    link.href = objectUrl
    link.download = filename
    link.hidden = true
    document.body.appendChild(link)
    link.click()
  } finally {
    link.remove()
    // Let the browser consume the Blob URL after click dispatch before it is
    // reclaimed. Some engines resolve the download asynchronously.
    setTimeout(() => URL.revokeObjectURL(objectUrl), 0)
  }

  return { content, filename }
}
