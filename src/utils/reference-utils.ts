/**
 * 引用分组工具函数
 * 用于检测和分组连续出现的引用标记
 */

import type { ReferenceChunk } from './reference-replacer'

/**
 * 引用匹配结果
 */
export interface ReferenceMatch {
  /** 引用 ID（数字字符串） */
  id: string
  /** 完整匹配的字符串，如 [ID:0] */
  fullMatch: string
  /** 匹配开始位置 */
  start: number
  /** 匹配结束位置 */
  end: number
}

/**
 * 引用分组类型
 */
export type ReferenceGroup = ReferenceMatch[]

/** 正文是否带有 `[ID:n]` 引用标记（不论能否解析到引用） */
export const hasCitationMarkers = (text: string): boolean =>
  findAllReferenceMatches(text).length > 0

/**
 * Streaming text can stop mid-marker (`[ID:1`); drop that unfinished tail
 * so protocol text never flashes before the marker completes.
 */
export const withoutPartialCitation = (text: string): string =>
  text.replace(/\[(?:I(?:D(?::\d*)?)?)?$/, '')

// A fence can span multiple stream frames. Backtick spans close only with
// a run of equal length. A lone backtick in a sentence must not hide later sources.
const ANSWER_TOKENS = [
  /^ {0,3}(?:>[ \t]{0,4})*(?<delimiter>`{3,}(?!`)(?=[^`\n]*$)|~{3,})(?<suffix>[^\n]*)/,
  /(?<ticks>`+)/,
  /\n(?:[ \t]*\r?\n)+/,
  /\[ID:(?<id>\d+)\]/,
  /^(?<indent> {4}| {0,3}\t)/,
  /<(?<closing>\/?)(?<tag>[a-zA-Z]+)(?:\s[^<>]*)?>/,
]
  .map((pattern) => pattern.source)
  .join('|')

function escapedAt(text: string, index: number): boolean {
  let start = index
  while (start && text[start - 1] === '\\') start--
  return (index - start) % 2 !== 0
}

/** Visible protocol markers, with offsets in the unmodified Markdown. */
export function findAllReferenceMatches(text: string): ReferenceMatch[] {
  if (!text.includes('[ID:')) return []
  const matches: ReferenceMatch[] = []
  let fence = ''
  let htmlCode = ''
  let blockStart = text.match(/^(?:[ \t]*\r?\n)*/)?.[0].length ?? 0
  let span: { length: number; firstMatch: number } | undefined
  const tokens = new RegExp(ANSWER_TOKENS, 'gm')
  for (let token = tokens.exec(text); token; token = tokens.exec(text)) {
    const raw = token[0]
    const { delimiter, suffix, ticks, id, indent, closing, tag } = token.groups!
    if (fence) {
      if (delimiter?.startsWith(fence) && !suffix.trim()) fence = ''
    } else if (htmlCode) {
      if (closing && tag.toLowerCase() === htmlCode) htmlCode = ''
    } else if (delimiter) {
      fence = delimiter
      span = undefined
    } else if (tag) {
      const name = tag.toLowerCase()
      if (
        !span &&
        !closing &&
        (name === 'code' || name === 'pre') &&
        !escapedAt(text, token.index) &&
        !raw.endsWith('/>')
      )
        htmlCode = name
    } else if (indent) {
      // Four spaces start a code block only at a block boundary, not
      // on a continuation line in a paragraph. Leave the newline to the lexer.
      if (token.index !== blockStart) continue
      const end = text.indexOf('\n', tokens.lastIndex)
      if (end < 0) break
      blockStart = end + 1
      tokens.lastIndex = end
    } else if (ticks) {
      if (span?.length === ticks.length) {
        matches.length = span.firstMatch
        span = undefined
      } else if (!span && !escapedAt(text, token.index)) {
        span = { length: ticks.length, firstMatch: matches.length }
      }
    } else if (!id) {
      blockStart = tokens.lastIndex
      span = undefined
    } else if (!escapedAt(text, token.index)) {
      matches.push({
        id,
        fullMatch: raw,
        start: token.index,
        end: token.index + raw.length,
      })
    }
  }
  return matches
}

/** Sentence punctuation right after a marker: it belongs to the claim before it. */
export function punctuationAt(text: string, index: number): string {
  const punctuation = /[。．，、；：！？.,;:!?]*/y
  punctuation.lastIndex = index
  return punctuation.exec(text)![0]
}

/**
 * Models write "claim [ID:0].": once the marker is gone from between them, its
 * space would stand before the full stop. The space of a bullet, a number or a
 * heading sign is Markdown and stays, and so does the one that ends an address:
 * a "。" would become part of the link.
 */
export function withoutMarkerSpace(claim: string): string {
  const start = claim.lastIndexOf('\n') + 1
  const line = claim.slice(start)
  const words = line.replace(/[ \t]+$/, '')
  return /^(?:[ \t>#*+-]|\d+[.)])*$/.test(words) ||
    /(?<![(<])(?:https?:\/\/|www\.)\S*$/.test(words)
    ? claim
    : claim.slice(0, start) + words
}

/** A plain-text preview omits citations but keeps literals such as code examples. */
export function withoutCitationMarkers(text: string): string {
  let result = ''
  let cursor = 0
  for (const match of findAllReferenceMatches(text)) {
    result += text.slice(cursor, match.start)
    cursor = match.end
    if (punctuationAt(text, cursor)) result = withoutMarkerSpace(result)
  }
  return result + text.slice(cursor)
}

/**
 * 将连续出现的引用分组
 *
 * 例如：
 * - 输入: "文本[ID:0][ID:1]更多文本[ID:2]"
 * - 输出: [[{id:'0',...}, {id:'1',...}], [{id:'2',...}]]
 *
 * 判断连续的规则：当前引用的 start 等于上一个引用的 end
 *
 * @param text 要分析的文本
 * @returns 分组后的引用数组（二维数组）
 */
export function groupConsecutiveReferences(text: string): ReferenceGroup[] {
  const matches = findAllReferenceMatches(text)
  const groups: ReferenceGroup[] = []

  if (matches.length === 0) return groups

  let currentGroup: ReferenceGroup = [matches[0]]

  for (let i = 1; i < matches.length; i++) {
    const prevMatch = currentGroup[currentGroup.length - 1]
    const currentMatch = matches[i]

    // 如果当前引用紧邻上一个引用（end === start），则属于同一组
    if (currentMatch.start === prevMatch.end) {
      currentGroup.push(currentMatch)
    } else {
      // 否则保存当前组并开始新组
      groups.push(currentGroup)
      currentGroup = [currentMatch]
    }
  }

  // 不要忘记最后一组
  groups.push(currentGroup)

  return groups
}

/**
 * 判断图片类型文档
 * 支持 'image' 和 'table' 类型
 */
const IMAGE_DOC_TYPES = ['image', 'table']

/**
 * 判断一个 chunk 是否为图片类型
 * @param chunk 引用 chunk 数据
 * @returns 是否为图片类型
 */
export function isImageChunk(chunk?: ReferenceChunk): boolean {
  return IMAGE_DOC_TYPES.includes(chunk?.doc_type ?? chunk?.doc_type_kwd ?? '')
}

/** 图片类型且带有可读取的图片 */
export const hasPicture = (chunk?: ReferenceChunk): boolean =>
  isImageChunk(chunk) && Boolean(chunk?.image_id)

/** 连续引用的两处以上都是图片时，在正文原处直接展示图片 */
export const isPictureGroup = (
  group: ReferenceGroup,
  chunks: ReferenceChunk[],
): boolean =>
  group.length > 1 &&
  group.every(({ id }) => hasPicture(getChunkByRefId(id, chunks)))

/**
 * 获取引用对应的 chunk 数据
 * @param refId 引用 ID
 * @param chunks 所有引用 chunk 数据
 * @returns chunk 数据或 undefined
 */
export function getChunkByRefId(
  refId: string,
  chunks: ReferenceChunk[],
): ReferenceChunk | undefined {
  if (!/^\d+$/.test(refId)) return undefined
  const index = Number(refId)
  const hasExplicitKeys = chunks.some(
    (chunk) =>
      chunk.reference_key !== undefined || chunk.reference_index !== undefined,
  )
  return hasExplicitKeys
    ? chunks.find((chunk) =>
        chunk.reference_key !== undefined
          ? chunk.reference_key === refId
          : chunk.reference_index === index,
      )
    : chunks[index]
}
