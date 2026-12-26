/**
 * Finds a chunk's passage in the text of its document.
 *
 * The parser joined lines, dropped markup and turned tables into HTML, so the
 * two are compared by their letters and digits alone.
 */

/** Fewer letters than this name no particular place in a document. */
const MIN_QUOTE = 6
/** A sentence this long can anchor a passage that was altered elsewhere. */
const MIN_SEGMENT = 8
/** How much of an altered passage has to be there to call it found. */
const MIN_COVERAGE = 0.4
/** Enough places to step through. */
const MAX_MATCHES = 50
const MAX_SEGMENTS = 400

export interface FoldedText {
  text: string
  /** For every letter in `text`, its offset in the original. */
  offsets: number[]
}

/** Offsets in the folded text; the end is exclusive. */
export interface QuoteSpan {
  start: number
  end: number
}

/** One place the passage was found: one span, or several around changes. */
export type QuoteMatch = QuoteSpan[]

const LETTER = /[\p{L}\p{N}]/u

function foldInto(target: FoldedText, parts: string[], source: string) {
  let offset = 0
  for (const char of source) {
    const code = char.charCodeAt(0)
    if (code >= 0x4e00 && code <= 0x9fff) {
      parts.push(char)
      target.offsets.push(offset)
    } else {
      const plain = code < 0x80 ? char : char.normalize('NFKC')
      for (const unit of plain.toLowerCase()) {
        if (!LETTER.test(unit)) continue
        parts.push(unit)
        for (let i = 0; i < unit.length; i++) target.offsets.push(offset)
      }
    }
    offset += char.length
  }
}

export function foldText(source: string): FoldedText {
  const target: FoldedText = { text: '', offsets: [] }
  const parts: string[] = []
  foldInto(target, parts, source)
  target.text = parts.join('')
  return target
}

const ROW_END = /<\/(?:tr|p|li|h[1-6]|caption|div)>|<br\s*\/?>/gi
const TAG = /<\/?[a-z][^<>]*>/gi

/** The passage without the markup that a rendered document does not show. */
export function plainQuote(content: string): string {
  const text = content
    .replace(ROW_END, '\n')
    .replace(TAG, ' ')
    // Markdown that renders as no text: code fences, image names, link
    // targets and the numbers of a list.
    .replace(/^\s*(?:```|~~~).*$/gm, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(?:>\s*)*\d+[.)]\s+/gm, '')
  if (!text.includes('&')) return text
  const inert = new DOMParser().parseFromString(
    text.replace(/</g, '&lt;'),
    'text/html',
  )
  return inert.body.textContent ?? text
}

function occurrences(haystack: string, needle: string, limit: number) {
  const starts: number[] = []
  let from = haystack.indexOf(needle)
  while (from !== -1 && starts.length < limit) {
    starts.push(from)
    from = haystack.indexOf(needle, from + needle.length)
  }
  return starts
}

/** Every place in the folded `haystack` where the passage stands. */
export function findQuote(haystack: string, content: string): QuoteMatch[] {
  const cleaned = plainQuote(content)
  const quotes = new Set([foldText(content).text, foldText(cleaned).text])
  for (const quote of quotes) {
    if (quote.length < MIN_QUOTE) continue
    const starts = occurrences(haystack, quote, MAX_MATCHES)
    if (starts.length)
      return starts.map((start) => [{ start, end: start + quote.length }])
  }
  const altered = findAlteredQuote(haystack, cleaned)
  return altered ? [altered] : []
}

/**
 * The parser may add headings, drop a caption or reorder a cell. Sentences
 * that stand once in the document then mark the place, if enough of them
 * gather there.
 */
function findAlteredQuote(haystack: string, text: string): QuoteMatch | null {
  const segments = text
    .split(/[\n。！？!?;；]+|\.\s/)
    .slice(0, MAX_SEGMENTS)
    .map((segment) => foldText(segment).text)
    .filter((segment) => segment.length >= MIN_SEGMENT)
  const total = segments.reduce((sum, segment) => sum + segment.length, 0)
  if (total === 0) return null

  const repeated: string[] = []
  const anchors: QuoteSpan[] = []
  for (const segment of new Set(segments)) {
    const starts = occurrences(haystack, segment, 2)
    if (starts.length === 1)
      anchors.push({ start: starts[0], end: starts[0] + segment.length })
    else if (starts.length > 1) repeated.push(segment)
  }
  anchors.sort((a, b) => a.start - b.start)

  // The stretch of the document, about as long as the passage, that holds
  // the most of it.
  const reach = Math.max(400, total * 2)
  let best = { first: 0, last: -1, length: 0 }
  let first = 0
  let length = 0
  anchors.forEach((anchor, last) => {
    length += anchor.end - anchor.start
    while (anchor.end - anchors[first].start > reach) {
      length -= anchors[first].end - anchors[first].start
      first++
    }
    if (length > best.length) best = { first, last, length }
  })
  const spans = anchors.slice(best.first, best.last + 1)
  if (!spans.length) return null

  // Repeated sentences belong to the passage when they stand inside it.
  const from = spans[0].start
  const to = spans[spans.length - 1].end
  const around = haystack.slice(Math.max(0, from - 200), to + 200)
  const shift = Math.max(0, from - 200)
  for (const segment of repeated)
    for (const start of occurrences(around, segment, MAX_MATCHES))
      spans.push({
        start: shift + start,
        end: shift + start + segment.length,
      })

  const merged = mergeSpans(spans)
  const covered = merged.reduce((sum, span) => sum + span.end - span.start, 0)
  return covered >= total * MIN_COVERAGE ? merged : null
}

function mergeSpans(spans: QuoteSpan[]): QuoteSpan[] {
  const merged: QuoteSpan[] = []
  for (const span of spans.toSorted((a, b) => a.start - b.start)) {
    const last = merged[merged.length - 1]
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end)
    else merged.push({ ...span })
  }
  return merged
}

/** The visible text below `root`, and the way back from it to the nodes. */
export function indexText(root: Node, skip = 'style, script') {
  const doc = root.ownerDocument ?? (root as Document)
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const folded: FoldedText = { text: '', offsets: [] }
  const parts: string[] = []
  const nodes: { node: Text; start: number }[] = []
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    if (node.parentElement?.closest(skip)) continue
    nodes.push({ node, start: folded.offsets.length })
    foldInto(folded, parts, node.data)
  }
  folded.text = parts.join('')

  /** One range per text node, so that nothing between them is marked. */
  const toRanges = (match: QuoteMatch): Range[] =>
    match.flatMap(({ start, end }) => {
      const ranges: Range[] = []
      let index = nodes.findLastIndex((entry) => entry.start <= start)
      for (; index < nodes.length && nodes[index].start < end; index++) {
        const from = Math.max(start, nodes[index].start)
        const to = Math.min(
          end,
          nodes[index + 1]?.start ?? folded.offsets.length,
        )
        if (to <= from) continue
        const { node } = nodes[index]
        const last = folded.offsets[to - 1]
        const range = doc.createRange()
        range.setStart(node, folded.offsets[from])
        range.setEnd(
          node,
          last + ((node.data.codePointAt(last) ?? 0) > 0xffff ? 2 : 1),
        )
        ranges.push(range)
      }
      return ranges
    })

  return { text: folded.text, toRanges }
}

/** The rows of a table that a chunk's `column：value; column：value` lines or
 * HTML rows describe. */
export function findRows(rows: string[][], content: string): number[] {
  const lines = plainQuote(content)
    .split('\n')
    .map((line) => foldText(line).text)
    .filter((line) => line.length >= MIN_QUOTE)
    .slice(0, MAX_SEGMENTS)
  if (!lines.length) return []

  const found = new Set<number>()
  const cells = rows.map((row) =>
    row.map((cell) => foldCell(cell)).filter(Boolean),
  )
  for (const line of lines) {
    let best = 0
    let matches: number[] = []
    cells.forEach((row, index) => {
      const weight = rowWeight(row, line)
      if (weight < MIN_QUOTE || weight < best) return
      if (weight > best) matches = []
      best = weight
      matches.push(index)
    })
    // A line that fits many rows says nothing about where it stands.
    if (matches.length <= 3) matches.forEach((index) => found.add(index))
  }
  return [...found].sort((a, b) => a - b)
}

/** The parser reads numbers as numbers: 0.50 became 0.5, and 7 became 7.0. */
function foldCell(cell: string): string {
  const value = cell.trim()
  return /^-?\d+\.\d+$/.test(value) && Number.isFinite(Number(value))
    ? foldText(String(Number(value))).text
    : foldText(value).text
}

/** The letters of a row, when all its cells stand in the line, in order. */
function rowWeight(row: string[], line: string): number {
  let from = 0
  let weight = 0
  for (const cell of row) {
    const at = line.indexOf(cell, from)
    if (at === -1) return 0
    from = at + cell.length
    weight += cell.length
  }
  return weight
}
