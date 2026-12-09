import type { Parser } from '@ant-design/x-markdown/es/XMarkdown/core'

/**
 * Cuts a Markdown document into its top-level blocks. A streamed answer is
 * rendered block by block: only the last ones change from frame to frame, and
 * the finished ones are neither parsed nor rendered again.
 *
 * The method is Streamdown's `parseMarkdownIntoBlocks` (vercel/streamdown,
 * packages/streamdown/lib/parse-blocks.tsx, Apache-2.0): take the block
 * tokens of marked's lexer, keep an HTML element and everything up to its
 * closing tag in one block, keep a document with link definitions whole
 * (any block may refer to them), and while a stream grows lex only the part
 * after the last block that can no longer change.
 *
 * What differs here:
 * - The lexer is the renderer's own marked instance, so each block is lexed
 *   exactly as it will be parsed, extensions (TeX) included. Streamdown's
 *   pairing of `$$` across blocks and its footnote check exist for a second
 *   parser and are left out: marked has no footnotes, so a `[^1]` is plain
 *   text in the whole document and in its blocks alike.
 * - The parse that is reused belongs to one splitter, made per answer, not to
 *   the module, so two answers streaming at once do not evict each other.
 */
export type MarkdownLexerSource = Pick<
  Parser['markdownInstance'],
  'Lexer' | 'defaults'
>
type Token = ReturnType<
  InstanceType<MarkdownLexerSource['Lexer']>['blockTokens']
>[number]

// Hyphens and colons, so custom tags like <ai-thinking> are followed too.
const openingTagPattern = /<([A-Za-z][\w:-]*)[\s>/]/
const voidElements = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
])
const tagPatterns = new Map<string, { open: RegExp; close: RegExp }>()

function patternsFor(tagName: string) {
  const tag = tagName.toLowerCase()
  let patterns = tagPatterns.get(tag)
  if (!patterns) {
    patterns = {
      open: new RegExp(`<${tag}(?=[\\s>/])[^>]*>`, 'gi'),
      close: new RegExp(`</${tag}(?=[\\s>])[^>]*>`, 'gi'),
    }
    tagPatterns.set(tag, patterns)
  }
  return patterns
}

/** Opening tags that are not self-closing (`<div />`). */
function countOpenTags(block: string, tagName: string): number {
  if (voidElements.has(tagName.toLowerCase())) return 0
  let count = 0
  for (const tag of block.match(patternsFor(tagName).open) ?? [])
    if (!tag.trimEnd().endsWith('/>')) count += 1
  return count
}

const countCloseTags = (block: string, tagName: string): number =>
  block.match(patternsFor(tagName).close)?.length ?? 0

function mergeTokensIntoBlocks(tokens: Token[]): string[] {
  const blocks: string[] = []
  // The element that is open, once per level of the same tag inside it.
  const htmlStack: string[] = []
  for (const token of tokens) {
    const raw = token.raw
    if (htmlStack.length > 0) {
      // The renderer builds each block's elements on its own: an element
      // closed in a later block would end with the block it opened in.
      blocks[blocks.length - 1] += raw
      const tracked = htmlStack[htmlStack.length - 1]
      const opened = countOpenTags(raw, tracked)
      const closed = countCloseTags(raw, tracked)
      for (let i = 0; i < opened; i += 1) htmlStack.push(tracked)
      for (let i = 0; i < closed && htmlStack.length > 0; i += 1)
        htmlStack.pop()
      continue
    }
    if (token.type === 'html' && 'block' in token && token.block) {
      const tagName = openingTagPattern.exec(raw)?.[1]
      if (tagName && countOpenTags(raw, tagName) > countCloseTags(raw, tagName))
        htmlStack.push(tagName)
    }
    // Blank lines are their own token; they stay with the block they end.
    if (token.type === 'space' && blocks.length > 0) {
      blocks[blocks.length - 1] += raw
      continue
    }
    blocks.push(raw)
  }
  return blocks
}

const blankLineEnding = '\n\n'

/**
 * How many leading blocks cannot change when text is appended. Text before
 * the tail can still change meaning: "2" after a list is a paragraph, "2." is
 * another item of that list. A block is final once it ends with a blank line
 * and the block after it is complete, that is, followed by another one.
 */
function countStableBlocks(blocks: string[]): number {
  for (let i = blocks.length - 3; i >= 0; i -= 1)
    if (blocks[i].endsWith(blankLineEnding)) return i + 1
  return 0
}

/**
 * A block is a slice of the text it was lexed from, and V8 keeps that whole
 * text alive while the slice exists. Copied, a kept block does not pin every
 * intermediate text of a stream.
 */
const copyString = (value: string): string => ` ${value}`.slice(1)

interface ParsedBlocks {
  input: string
  blocks: string[]
  /**
   * Leading blocks known to sit at their offsets in `input`, and their
   * length. marked trims a few raws (a bare "- " lexes to "-\n"), so an
   * offset is checked before the text after it is lexed on its own.
   */
  verifiedCount: number
  verifiedLength: number
}

const lineEndingPattern = /\r\n|\r/g

/**
 * A function from a document to its blocks (never none), which remembers its
 * last answer: called with the same text it returns the same array, and
 * called with a longer one it keeps the block strings that cannot have
 * changed.
 */
export function createMarkdownBlockSplitter(
  marked: MarkdownLexerSource,
): (markdown: string) => string[] {
  let last: ParsedBlocks | null = null

  // Only block tokens are needed; `lexer()` would also run the inline
  // tokenizer over every block. Definitions are collected on the lexer from
  // every nesting level, but not from code.
  const lexBlocks = (markdown: string) => {
    const lexer = new marked.Lexer(marked.defaults)
    const tokens = lexer.blockTokens(markdown)
    return {
      tokens,
      hasLinkDefinitions: Object.keys(lexer.tokens.links).length > 0,
    }
  }

  const reuse = (previous: ParsedBlocks, input: string) => {
    if (
      input.length <= previous.input.length ||
      // A slice compared with === is one bulk comparison.
      input.slice(0, previous.input.length) !== previous.input
    )
      return null
    // One block when the document has definitions: nothing is stable then.
    const stableCount = countStableBlocks(previous.blocks)
    if (stableCount === 0) return null
    let { verifiedCount, verifiedLength } = previous
    // The tail can shrink the stable part (a setext underline can pull
    // several blocks into one), so no more blocks are trusted than are stable.
    if (verifiedCount > stableCount) {
      verifiedCount = stableCount
      verifiedLength = 0
      for (let i = 0; i < verifiedCount; i += 1)
        verifiedLength += previous.blocks[i].length
    }
    while (
      verifiedCount < stableCount &&
      input.startsWith(previous.blocks[verifiedCount], verifiedLength)
    ) {
      verifiedLength += previous.blocks[verifiedCount].length
      verifiedCount += 1
    }
    if (verifiedCount !== stableCount) return null
    const tail = lexBlocks(input.slice(verifiedLength))
    if (tail.hasLinkDefinitions) return null
    return {
      input,
      blocks: previous.blocks
        .slice(0, stableCount)
        .concat(mergeTokensIntoBlocks(tail.tokens).map(copyString)),
      verifiedCount,
      verifiedLength,
    }
  }

  return (markdown) => {
    // The lexer normalises line endings first; the same here, so that the
    // blocks join back into the text.
    const input = markdown.includes('\r')
      ? markdown.replace(lineEndingPattern, '\n')
      : markdown
    if (last?.input === input) return last.blocks
    let parsed = last ? reuse(last, input) : null
    if (!parsed) {
      const { tokens, hasLinkDefinitions } = lexBlocks(input)
      const blocks = hasLinkDefinitions ? [] : mergeTokensIntoBlocks(tokens)
      parsed = {
        input,
        blocks: blocks.length > 0 ? blocks.map(copyString) : [input],
        verifiedCount: 0,
        verifiedLength: 0,
      }
    }
    last = parsed
    return parsed.blocks
  }
}
