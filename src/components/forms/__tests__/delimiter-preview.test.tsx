import { expect, it } from 'vitest'
import { delimiterTokens } from '../delimiter-tokens'

it('sorts literals by code point length with stable ties and keeps unmatched backticks', () => {
  const raw = (input?: string) =>
    delimiterTokens(input).map((token) => token.raw)
  expect(raw()).toEqual([])
  expect(raw('')).toEqual([])
  expect(raw('。\n`##`;。`##``END`🍀')).toEqual([
    'END',
    '##',
    '。',
    '\n',
    ';',
    '🍀',
  ])
  expect(raw('X🧪`.*``🧪0``a\r\nb`\r\n\n')).toEqual([
    'a\nb',
    '.*',
    '🧪0',
    'X',
    '🧪',
    '\n',
  ])
  expect(raw('``')).toEqual(['`'])
  expect(raw('`open')).toEqual(['`', 'o', 'p', 'e', 'n'])
  expect(raw('``ok``')).toEqual(['ok', '`'])
  expect(raw('`#`##')).toEqual(['#'])
  expect(raw('\\n')).toEqual(['\\', 'n'])
})

it('distinguishes whitespace from literal glyphs even when the preview looks the same', () => {
  expect(delimiterTokens('\n↵\t\r \f\v`\r\n`')).toEqual([
    { raw: '\n', display: '↵' },
    { raw: '↵', display: '↵' },
    { raw: '\t', display: '⇥' },
    { raw: ' ', display: '␣' },
    { raw: '\f', display: '␌' },
    { raw: '\v', display: '␋' },
  ])
})
