import { Parser } from '@ant-design/x-markdown/es/XMarkdown/core'
import type { Token, Tokens } from 'marked'
import { markdownConfig } from '@/components/chat/MarkdownCodeBlock'
import { findAllReferenceMatches } from '@/utils/reference-utils'

/**
 * Text as Markdown that reads the same and does nothing: no markup, no raw
 * HTML, no reference. The document's structure is written by the export.
 */
export const escapeMarkdown = (text: string): string =>
  text
    .replace(/\\/g, '\\\\')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    // Only in front of a bracket does it turn a link into an image.
    .replace(/!(?=\[|$)/g, '\\!')
    .replace(/([`*_#|~$[\]])/g, '\\$1')

export const blockSchemes = (text: string): string =>
  text.replace(/\b(javascript|data|vbscript)\s*:/gi, '$1-blocked:')

const ENTITY = /(&(?:#\d{1,7}|#x[\da-f]{1,6}|[a-z][\da-z]{1,31});)/i

/** Text of the answer: an entity in it is a character, not an ampersand. */
const text = (value: string) =>
  value
    .split(ENTITY)
    .map((part, index) => (index % 2 ? part : escapeMarkdown(part)))
    .join('')

/** What the page would run, load or not show as text is written out instead. */
const inert = (raw: string) => escapeMarkdown(blockSchemes(raw.trim()))

function safeUrl(href: string): string | null {
  try {
    if (!/^(?:https?|mailto):$/.test(new URL(href).protocol)) return null
  } catch {
    return null
  }
  return href.replace(
    /[\s<>()[\]\\|`]/g,
    (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`,
  )
}

/** A run of backticks longer than any in the code, so the code cannot end it. */
const fenceFor = (code: string, shortest: number) =>
  '`'.repeat(
    Math.max(
      shortest,
      ...(code.match(/`+/g) ?? []).map((run) => run.length + 1),
    ),
  )

/** TeX stays TeX, but a viewer without math must not find a tag or a link in it. */
const tex = (source: string) =>
  source
    .replace(/</g, '\\lt ')
    .replace(/>/g, '\\gt ')
    .replace(/\](?=[([:])/g, '] ')

const indent = (block: string, by: string) =>
  block.replace(/\n(?=[^\n])/g, `\n${by}`)

/** Formatting without attributes; everything else is shown as text. */
const PLAIN_TAG = /^<\/?(?:br|sub|sup)\s*\/?>$/i

function inline(tokens: Token[] = [], cell = false): string {
  return tokens
    .map((token) => {
      switch (token.type) {
        case 'text':
          return token.tokens
            ? inline(token.tokens, cell)
            : text((token as Tokens.Text).text)
        case 'escape': {
          const { text: character } = token as Tokens.Escape
          return /[<>&]/.test(character)
            ? escapeMarkdown(character)
            : `\\${character}`
        }
        case 'strong':
          return `**${inline(token.tokens, cell)}**`
        case 'em':
          return `*${inline(token.tokens, cell)}*`
        case 'del':
          return `~~${inline(token.tokens, cell)}~~`
        case 'br':
          return cell ? '<br>' : '  \n'
        case 'codespan': {
          const code = (token as Tokens.Codespan).text
          const fence = fenceFor(code, 1)
          const pad = /^`|`$/.test(code) ? ' ' : ''
          const span = `${fence}${pad}${code}${pad}${fence}`
          return cell ? span.replace(/\|/g, '\\|') : span
        }
        case 'inlineKatex': {
          const source = tex((token as Tokens.Generic).text as string)
          if (cell)
            return `$${source.replace(/\n/g, ' ').replace(/\|/g, '\\|')}$`
          return source.includes('\n') ? `$$${source}$$` : `$${source}$`
        }
        case 'link': {
          const { href, raw, text: label } = token as Tokens.Link
          const url = safeUrl(href)
          if (!url) return inert(raw)
          return label === href
            ? `<${url}>`
            : `[${inline(token.tokens, cell)}](${url})`
        }
        // An image is a request to wherever the text points: offer the link.
        case 'image': {
          const { href, text: label } = token as Tokens.Image
          const url = safeUrl(href)
          const name = text(label || (url ?? ''))
          return url ? `[${name}](${url})` : name
        }
        case 'html':
          return PLAIN_TAG.test(token.raw)
            ? token.raw
            : inlineHtml(token as Tokens.HTML)
        default:
          return inert(token.raw)
      }
    })
    .join('')
}

const COMMENT = /<!--[\s\S]*?(?:-->|$)/g
const inlineHtml = ({ raw }: { raw: string }) => inert(raw.replace(COMMENT, ''))

function list({ items, ordered, start, loose }: Tokens.List): string {
  return items
    .map((item, index) => {
      const marker = ordered ? `${(Number(start) || 0) + index}. ` : '- '
      const box = item.task ? (item.checked ? '[x] ' : '[ ] ') : ''
      const content = blocks(item.tokens, 0, loose)
      return `${marker}${box}${indent(content, ' '.repeat(marker.length))}`
    })
    .join(loose ? '\n\n' : '\n')
}

function table({ align, header, rows }: Tokens.Table): string {
  const row = (cells: string[]) => `| ${cells.join(' | ')} |`
  const content = (cells: Tokens.TableCell[]) =>
    row(cells.map(({ tokens }) => inline(tokens, true).trim()))
  return [
    content(header),
    row(
      align.map((side) =>
        side === 'center'
          ? ':---:'
          : side === 'right'
            ? '---:'
            : side === 'left'
              ? ':---'
              : '---',
      ),
    ),
    ...rows.map(content),
  ].join('\n')
}

function blocks(tokens: Token[], headingShift: number, loose = true): string {
  let result = ''
  for (const token of tokens) {
    const block = blockOf(token, headingShift)
    if (!block) continue
    // Only a list may follow the text of a tight item without a blank line.
    if (result) result += token.type === 'list' && !loose ? '\n' : '\n\n'
    result += block
  }
  return result
}

function blockOf(token: Token, headingShift: number): string {
  switch (token.type) {
    case 'space':
    case 'def':
      return ''
    case 'heading': {
      const { depth, tokens } = token as Tokens.Heading
      const level = Math.min(6, Math.max(1, depth + headingShift))
      return `${'#'.repeat(level)} ${inline(tokens)}`
    }
    case 'paragraph':
      return inline(token.tokens)
    case 'text':
      return token.tokens ? inline(token.tokens) : inline([token])
    case 'list':
      return list(token as Tokens.List)
    case 'table':
      return table(token as Tokens.Table)
    case 'blockquote':
      return blocks(token.tokens ?? [], headingShift).replace(/^/gm, '> ')
    case 'hr':
      return '***'
    case 'code': {
      const { text: code, lang } = token as Tokens.Code
      const fence = fenceFor(code, 3)
      const language = /^[\w+#.-]*/.exec(lang ?? '')![0]
      return `${fence}${language}\n${code}\n${fence}`
    }
    case 'blockKatex':
      return `$$\n${tex((token as Tokens.Generic).text as string)
        .replace(/\n\s*(?=\n)/g, '')
        .trim()}\n$$`
    case 'html':
      return inlineHtml(token as Tokens.HTML)
    default:
      return inert(token.raw)
  }
}

let parser: Parser['markdownInstance'] | undefined

/**
 * An answer as the page reads it, written again as Markdown. It is parsed with
 * the page's own rules and built from the result, never cut out of the source:
 * what another viewer might take for HTML, a script or an image to load is
 * then plain text there, whatever that viewer thinks of the source.
 *
 * Headings start at `topHeading`; `numberOf` gives the number the page shows
 * for a citation marker.
 */
export function answerToMarkdown(
  answer: string,
  topHeading: number,
  numberOf: (id: string) => number,
): string {
  // As on the page, a citation is a tag while the text is parsed: it ends a
  // URL and closes bold text exactly where it does there.
  let tag = 'cite-mark'
  while (answer.includes(tag)) tag += 'x'
  let source = ''
  let end = 0
  for (const match of findAllReferenceMatches(answer)) {
    source += `${answer.slice(end, match.start)}<${tag}>${numberOf(match.id)}</${tag}>`
    end = match.end
  }
  parser ??= new Parser({ markedConfig: markdownConfig }).markdownInstance
  const tokens = parser.lexer(source + answer.slice(end))
  const top = Math.min(
    6,
    ...tokens.map((token) =>
      token.type === 'heading' ? (token as Tokens.Heading).depth : 6,
    ),
  )
  return (
    blocks(tokens, topHeading - top)
      .replace(
        new RegExp(`&lt;${tag}&gt;(\\d+)&lt;/${tag}&gt;(?=([(:])?)`, 'g'),
        // `[1](` and `[1]:` would be a link and its target.
        (_match, number: string, next?: string) =>
          next ? `\\[${number}\\]` : `[${number}]`,
      )
      // Formulas and addresses write the tag their own way. No address holds a
      // number of this page.
      .replace(
        new RegExp(
          `\\\\lt ${tag}\\\\gt (\\d+)\\\\lt /${tag}\\\\gt ?(?=([([:])?)`,
          'g',
        ),
        (_match, number: string, next?: string) =>
          `[${number}]${next ? ' ' : ''}`,
      )
      .replace(new RegExp(`%3C${tag}%3E\\d+%3C/${tag}%3E`, 'g'), '')
  )
}
