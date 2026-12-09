import { Parser } from '@ant-design/x-markdown/es/XMarkdown/core'
import { afterEach, expect, it, vi } from 'vitest'
import { createChatLatexExtensions } from '../latex-extension'
import { createMarkdownBlockSplitter } from '../markdown-blocks'

// The lexer of the parser the chat renders with, TeX extensions included.
const marked = new Parser({
  markedConfig: { breaks: true, extensions: createChatLatexExtensions() },
}).markdownInstance
const split = (text: string) => createMarkdownBlockSplitter(marked)(text)
const lines = (...rows: string[]) => rows.join('\n') + '\n'
const firstLines = (blocks: string[]) =>
  blocks.map((block) => block.split('\n')[0])

afterEach(() => vi.restoreAllMocks())

it('makes a piece of every top-level block, with the blank lines after it', () => {
  const text = lines(
    'First paragraph',
    'on two lines.',
    '',
    'Second paragraph.',
    '',
    '## A heading',
    'Text right under it.',
    '',
    'A setext heading',
    '---',
    '',
    '| a | b |',
    '| - | - |',
    '| 1 | 2 |',
    '',
    '> a quote',
    '',
    '---',
    '',
    '    indented code',
    '',
    'Last paragraph.',
  )
  const blocks = split(text)
  expect(blocks.join('')).toBe(text)
  expect(firstLines(blocks)).toEqual([
    'First paragraph',
    'Second paragraph.',
    '## A heading',
    'Text right under it.',
    'A setext heading',
    '| a | b |',
    '> a quote',
    '---',
    '    indented code',
    'Last paragraph.',
  ])
  expect(blocks[0]).toBe('First paragraph\non two lines.\n\n')
})

it('keeps a list in one piece, loose items and their content included', () => {
  const text = lines(
    'Steps:',
    '',
    '- one',
    '',
    '- two',
    '',
    '  still item two',
    '',
    '  ```js',
    '  code in item two',
    '  ```',
    '',
    'After the list.',
    '',
    '1. numbered',
    '2. list',
  )
  expect(firstLines(split(text))).toEqual([
    'Steps:',
    '- one',
    'After the list.',
    '1. numbered',
  ])
})

it('does not cut fenced code or display math', () => {
  const text = lines(
    'Before.',
    '',
    '```ts',
    'const a = 1',
    '',
    'const b = 2',
    '```',
    '',
    '~~~',
    '```',
    '',
    'still inside the tilde fence',
    '~~~',
    '',
    '$$',
    'a = b',
    '',
    'c = d',
    '$$',
    '',
    'After.',
  )
  expect(firstLines(split(text))).toEqual([
    'Before.',
    '```ts',
    '~~~',
    '$$',
    'After.',
  ])
  // A fence that is still open holds everything after it.
  const open = lines('Before.', '', '```python', 'x = 1', '', 'y = 2')
  expect(split(open)).toEqual([
    'Before.\n\n',
    lines('```python', 'x = 1', '', 'y = 2'),
  ])
})

it('keeps an HTML element whole up to its closing tag, then cuts again', () => {
  const element = lines(
    '<details>',
    '<summary>More</summary>',
    '',
    'Inside the element.',
    '',
    '<details>',
    '',
    'Nested.',
    '',
    '</details>',
    '',
    'Still inside.',
    '',
    '</details>',
    '',
  )
  const text = 'Before.\n\n' + element + 'After.\n\nLast.\n'
  expect(split(text)).toEqual(['Before.\n\n', element, 'After.\n\n', 'Last.\n'])
  // Custom tags are followed like any other, across blank lines.
  expect(
    firstLines(split('<ai-note>\n\nOne.\n\nTwo.\n\n</ai-note>\n\nAfter.\n')),
  ).toEqual(['<ai-note>', 'After.'])
  // An element that needs no closing tag holds nothing, nor does one that
  // closes on its own line, nor inline HTML in a paragraph.
  expect(split('<hr>\n\nOne.\n\nTwo.\n')).toHaveLength(3)
  expect(split('<div>all here</div>\n\nOne.\n\nTwo.\n')).toHaveLength(3)
  expect(split('See <sup>1</sup>.\n\nNext.\n\nLast.\n')).toHaveLength(3)
  // One that is never closed holds the rest of the document.
  expect(split('Before.\n\n<div>\n\nOne.\n\nTwo.\n')).toHaveLength(2)
})

it('keeps a document with a link definition in one piece', () => {
  for (const text of [
    'A [link][ref].\n\nMore text.\n\n[ref]: https://a.example\n',
    // Marked finds a definition at every nesting level.
    'A [link][ref].\n\nMore text.\n\n> [ref]: https://a.example\n',
    'A [link][ref].\n\n<div>\n\n[ref]: https://a.example\n\n</div>\n',
  ])
    expect(split(text), text).toEqual([text])
  // The same line inside code defines nothing, and neither does a footnote:
  // marked has none, so it is plain text in the whole and in the pieces.
  expect(split('One.\n\n```\n[ref]: x\n```\n\nTwo.\n')).toHaveLength(3)
  expect(split('Note[^1].\n\nMore.\n\n[^1]: The note.\n')).toHaveLength(3)
})

it('gives the arriving line its own piece from its first character', () => {
  expect(split('One paragraph.\n\n')).toEqual(['One paragraph.\n\n'])
  expect(split('One paragraph.\n\nS')).toEqual(['One paragraph.\n\n', 'S'])
  // Until it turns out to continue the block above.
  const list = '1. one\n\n'
  expect(split(list + '2')).toEqual([list, '2'])
  expect(split(list + '2. two')).toEqual([list + '2. two'])
})

it('normalises line endings as the lexer does', () => {
  expect(split('One.\r\n\r\nTwo.\r\n')).toEqual(['One.\n\n', 'Two.\n'])
  // The lexer also trims a few blocks, so they need not join back.
  expect(split('One.\n\n- a ')).toEqual(['One.\n\n', '- a\n'])
})

const DOCUMENT = lines(
  'Intro paragraph.',
  '',
  '- a list',
  '- of two',
  '',
  '1. one',
  '',
  '2. two',
  '',
  'A setext heading',
  '===',
  '',
  'Middle paragraph.',
  '',
  '```sh',
  'echo one',
  '',
  'echo two',
  '```',
  '',
  '<details>',
  '',
  'Inside.',
  '',
  '</details>',
  '',
  '| a | b |',
  '| - | - |',
  '',
  '$$',
  'x',
  '',
  'y',
  '$$',
  '',
  '# A heading',
  '',
  'Closing paragraph.',
)

it('splits a growing document as it splits each text on its own', () => {
  const grow = createMarkdownBlockSplitter(marked)
  for (let length = 1; length <= DOCUMENT.length; length += 1) {
    const text = DOCUMENT.slice(0, length)
    const blocks = grow(text)
    expect(blocks, `at ${length}`).toEqual(split(text))
    // Asked again, it answers with the same array.
    expect(grow(text)).toBe(blocks)
  }
})

it('lexes only the end of a growing document and keeps the blocks before it', () => {
  const lexed = vi.spyOn(marked.Lexer.prototype, 'blockTokens')
  const grow = createMarkdownBlockSplitter(marked)
  const steps: string[][] = []
  const sources: string[] = []
  for (let length = 1; length <= DOCUMENT.length; length += 1) {
    lexed.mockClear()
    steps.push(grow(DOCUMENT.slice(0, length)))
    // The first call is the document's; the lexer calls itself for lists
    // and quotes.
    sources.push(lexed.mock.calls[0][0])
  }
  const last = steps.at(-1)!
  expect(last.length).toBeGreaterThan(8)
  expect(sources.at(-1)).toBe(last.slice(-2).join(''))
  expect(sources.at(-1)!.length).toBeLessThan(DOCUMENT.length / 4)
  // A block that could no longer change is the very same string afterwards.
  const early = steps[Math.floor(steps.length / 2)]
  expect(early.length).toBeGreaterThan(4)
  expect(last[0]).toBe(early[0])
  expect(last[1]).toBe(early[1])

  // Another document starts from nothing.
  lexed.mockClear()
  expect(grow('Something else.\n\nEntirely.\n')).toHaveLength(2)
  expect(lexed.mock.calls[0][0]).toBe('Something else.\n\nEntirely.\n')
})
