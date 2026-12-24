import { extractThinkContent } from './think-utils'

const MARKUP: readonly (readonly [RegExp, string])[] = [
  // Code is there to be copied, not to be listened to.
  [
    /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[`~]*[ \t]*$|(?![\s\S]))/gm,
    '',
  ],
  [/<!--[\s\S]*?-->|<\/?[a-z][^<>]*>/gi, ''],
  // Citations of the answer, and those of older ones.
  [/[ \t]*(?:\[ID:\d+\]|##\d+\$\$)/g, ''],
  [/!\[[^\]]*\]\([^)]*\)/g, ''],
  [/\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g, '$1'],
  // Rules, and the line between the head and the rows of a table.
  [
    /^[ \t]*(?:([-*_])(?:[ \t]*\1){2,}|\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)+\|?)[ \t]*$/gm,
    '',
  ],
  [/^[ \t]*(?:>[ \t]?)+/gm, ''],
  [/^[ \t]*#{1,6}[ \t]+/gm, ''],
  [/^[ \t]*[-*+][ \t]+(?:\[[ xX]\][ \t]+)?/gm, ''],
  [/(\*{1,3})(?=\S)([^*\n]*[^*\s])\1/g, '$2'],
  [
    /(?<![\p{L}\p{N}_])(_{1,3})(?=\S)([^_\n]*[^_\s])\1(?![\p{L}\p{N}_])/gu,
    '$2',
  ],
  [/~~(?=\S)([^~\n]+)~~/g, '$1'],
  [/(`+)([^`]+)\1/g, '$2'],
  [/\$\$|\\[()[\]]/g, ''],
  [/\\([\\`*_{}#+\-.!|>~])/g, '$1'],
]

/**
 * What is read aloud of an answer: its words, without Markdown, citations,
 * code and reasoning. Nothing is left of an answer that only shows a picture.
 */
export function speakableText(answer: string): string {
  const text = MARKUP.reduce(
    (rest, [pattern, words]) => rest.replace(pattern, words),
    extractThinkContent(answer).mainContent,
  )
  return text
    .split('\n')
    .map((line) =>
      /^\s*\|.*\|\s*$/.test(line)
        ? line
            .split('|')
            .map((cell) => cell.trim())
            .filter(Boolean)
            .join(', ')
        : line.trim(),
    )
    .filter(Boolean)
    .join('\n')
}
