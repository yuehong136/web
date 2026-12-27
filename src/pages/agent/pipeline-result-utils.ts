export enum PipelineResultChunkType {
  All = 'all',
  Text = 'text',
  Table = 'table',
  Image = 'image',
  Other = 'other',
}

export enum PipelineResultView {
  Chunks = 'chunks',
  Json = 'json',
}

export type PipelineOutputChunk = Record<string, unknown>

export interface PipelineResultSummary {
  totalChunks: number
  textChunks: number
  tableChunks: number
  imageChunks: number
  otherChunks: number
  vectorizedChunks: number
  totalTextCharacters: number
}

export interface ChunkMetadataEntry {
  key: string
  value: unknown
}

const vectorFieldPattern = /^q_\d+_vec$/
/** The words a text was cut into for the index: noise to a reader. */
const tokenFieldPattern = /_l?tks$/
const hiddenMetadataFields = new Set([
  'ck_type',
  'content_with_weight',
  'doc_type_kwd',
  'keywords',
  'questions',
  'summary',
  'text',
])

function isRecord(value: unknown): value is PipelineOutputChunk {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function toStringValue(value: unknown): string {
  if (typeof value === 'string') {
    return value
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  return ''
}

/** The text of a field that may hold one or several, one to a line. */
export function getFieldText(value: unknown): string {
  return Array.isArray(value)
    ? value.map(toStringValue).filter(Boolean).join('\n')
    : toStringValue(value)
}

function normalizeType(value: string): PipelineResultChunkType {
  const normalized = value.trim().toLowerCase()
  if (normalized === PipelineResultChunkType.Text) {
    return PipelineResultChunkType.Text
  }
  if (normalized === PipelineResultChunkType.Table) {
    return PipelineResultChunkType.Table
  }
  if (normalized === PipelineResultChunkType.Image) {
    return PipelineResultChunkType.Image
  }
  return PipelineResultChunkType.Other
}

export function isVectorField(fieldName: string): boolean {
  return vectorFieldPattern.test(fieldName)
}

/** The list of chunks in an output; undefined when it holds something else. */
export function findChunkList(output: unknown): unknown[] | undefined {
  if (Array.isArray(output)) return output
  if (!isRecord(output)) return undefined
  return ['chunks', 'data', 'items', 'result', 'output']
    .map((fieldName) => output[fieldName])
    .find(Array.isArray)
}

export function normalizePipelineOutputChunks(
  output: unknown,
): PipelineOutputChunk[] {
  return (findChunkList(output) ?? []).filter(isRecord)
}

export function getChunkText(chunk: PipelineOutputChunk): string {
  for (const fieldName of [
    'text',
    'content_with_weight',
    'content',
    'summary',
  ]) {
    const value = chunk[fieldName]
    if (typeof value === 'string' && value.trim()) {
      return value
    }
  }
  return ''
}

export function getChunkType(
  chunk: PipelineOutputChunk,
): PipelineResultChunkType {
  const explicitType = toStringValue(
    chunk.doc_type_kwd || chunk.ck_type || chunk.type,
  )
  if (explicitType) {
    return normalizeType(explicitType)
  }
  if (chunk.image || chunk.img_id) {
    return PipelineResultChunkType.Image
  }
  if (chunk.table || chunk.table_html) {
    return PipelineResultChunkType.Table
  }
  if (getChunkText(chunk)) {
    return PipelineResultChunkType.Text
  }
  return PipelineResultChunkType.Other
}

export function getChunkVectorFields(chunk: PipelineOutputChunk): string[] {
  return Object.keys(chunk).filter(isVectorField)
}

export function getChunkVectorDimensions(
  chunk: PipelineOutputChunk,
): number | null {
  for (const fieldName of getChunkVectorFields(chunk)) {
    const value = chunk[fieldName]
    if (Array.isArray(value)) {
      return value.length
    }
  }
  return null
}

export function getChunkPages(chunk: PipelineOutputChunk): number[] {
  const pages = chunk.page_num_int
  if (Array.isArray(pages)) {
    return [...new Set(pages.map(Number).filter(Number.isFinite))]
  }
  if (typeof pages === 'number' && Number.isFinite(pages)) {
    return [pages]
  }

  const positions = chunk.position_int
  if (Array.isArray(positions)) {
    const extractedPages = positions
      .map((position) => (Array.isArray(position) ? Number(position[0]) : NaN))
      .filter(Number.isFinite)
    return [...new Set(extractedPages)]
  }

  return []
}

export function getChunkMetadataEntries(
  chunk: PipelineOutputChunk,
): ChunkMetadataEntry[] {
  return Object.entries(chunk)
    .filter(
      ([key]) =>
        !hiddenMetadataFields.has(key) &&
        !isVectorField(key) &&
        !tokenFieldPattern.test(key),
    )
    .map(([key, value]) => ({ key, value }))
}

export function buildPipelineResultSummary(
  chunks: PipelineOutputChunk[],
): PipelineResultSummary {
  return chunks.reduce<PipelineResultSummary>(
    (summary, chunk) => {
      const chunkType = getChunkType(chunk)
      summary.totalChunks += 1
      summary.totalTextCharacters += getChunkText(chunk).length

      if (chunkType === PipelineResultChunkType.Text) {
        summary.textChunks += 1
      } else if (chunkType === PipelineResultChunkType.Table) {
        summary.tableChunks += 1
      } else if (chunkType === PipelineResultChunkType.Image) {
        summary.imageChunks += 1
      } else {
        summary.otherChunks += 1
      }

      if (getChunkVectorFields(chunk).length > 0) {
        summary.vectorizedChunks += 1
      }

      return summary
    },
    {
      totalChunks: 0,
      textChunks: 0,
      tableChunks: 0,
      imageChunks: 0,
      otherChunks: 0,
      vectorizedChunks: 0,
      totalTextCharacters: 0,
    },
  )
}

export function filterPipelineChunks(
  chunks: PipelineOutputChunk[],
  query: string,
  type: PipelineResultChunkType,
): PipelineOutputChunk[] {
  const normalizedQuery = query.trim().replace(/\s+/g, ' ').toLowerCase()
  // "#12" asks for that chunk, by the number it is shown under.
  const number = /^#(\d+)$/.exec(normalizedQuery)?.[1]

  return chunks.filter((chunk, index) => {
    const chunkType = getChunkType(chunk)
    if (type !== PipelineResultChunkType.All && chunkType !== type) {
      return false
    }

    if (!normalizedQuery) {
      return true
    }

    if (number) return index + 1 === Number(number)

    // What can be read, not the markup it is written in.
    const searchableText = [
      plainChunkText(chunk),
      chunk.summary,
      chunk.keywords,
      chunk.questions,
      chunk.img_id,
      chunk.id,
      chunk.chunk_id,
    ]
      .map(getFieldText)
      .join('\n')
      .toLowerCase()

    return searchableText.includes(normalizedQuery)
  })
}

const TAG = /(<\/?[a-z][^>]*>)/i
/** What stands for a character in the HTML that parsers write. */
const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#x27;': "'",
  '&#39;': "'",
  '&amp;': '&',
}

/** Chunk text without its markup, on as few lines as it can. */
export function plainChunkText(chunk: PipelineOutputChunk): string {
  return getChunkText(chunk)
    .replace(/<\/?[a-z][^>]*>/gi, ' ')
    .replace(
      /&(?:nbsp|lt|gt|quot|#x27|#39|amp);/gi,
      (entity) => ENTITIES[entity.toLowerCase()],
    )
    .replace(/\s+/g, ' ')
    .trim()
}

const escapeQuery = (query: string) =>
  query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Plain text cut at every match: the odd parts are the matches. */
export function splitMatches(text: string, query: string): string[] {
  const needle = escapeQuery(query)
  return needle
    ? text.split(new RegExp(`(${needle.replace(/\s+/g, '\\s+')})`, 'gi'))
    : [text]
}

/**
 * Marks every match in chunk text that may hold markup (parsers write tables
 * as HTML). It is still untrusted: show it through `ChunkContent` only.
 */
export function markChunkText(html: string, query: string): string {
  // A character may be written as an entity, which is marked whole or not.
  const needle = escapeQuery(query).replace(/\s+|[<>"'&]/g, (char) =>
    char.trim()
      ? `(?:${Object.keys(ENTITIES)
          .filter((entity) => ENTITIES[entity] === char)
          .join('|')}|${char})`
      : '(?:\\s|&nbsp;)+',
  )
  if (!needle) return html
  const pattern = new RegExp(`(${needle})|&#?\\w+;`, 'gi')
  return html
    .split(TAG)
    .map((part, index) =>
      // Every other part is a tag.
      index % 2
        ? part
        : part.replace(pattern, (all, match?: string) =>
            match ? `<em>${match}</em>` : all,
          ),
    )
    .join('')
}

/** The name of the file a run processed, when its output says so. */
export function getProcessedFileName(output: unknown): string | undefined {
  return isRecord(output) ? toStringValue(output.name) || undefined : undefined
}

export function createDisplayJson(value: unknown): unknown {
  return sanitizeDisplayValue(value, 0)
}

function sanitizeDisplayValue(value: unknown, depth: number): unknown {
  if (depth > 8) {
    return '[depth limit]'
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeDisplayValue(item, depth + 1))
  }

  if (!isRecord(value)) {
    return value
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, fieldValue]) => {
      if (isVectorField(key) && Array.isArray(fieldValue)) {
        return [key, `[vector omitted: ${fieldValue.length} dimensions]`]
      }
      return [key, sanitizeDisplayValue(fieldValue, depth + 1)]
    }),
  )
}
