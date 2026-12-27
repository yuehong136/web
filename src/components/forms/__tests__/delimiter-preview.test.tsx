import { expect, it } from 'vitest'
import { delimiterTokens } from '../delimiter-tokens'

it('groups nonempty quoted runs and preserves raw order, including unmatched backticks', () => {
  const raw = (input?: string) =>
    delimiterTokens(input).map((token) => token.raw)
  expect(raw()).toEqual([])
  expect(raw('')).toEqual([])
  expect(raw('。\n`##`;。`##``END`🍀')).toEqual([
    '。',
    '\n',
    '##',
    ';',
    'END',
    '🍀',
  ])
  expect(raw('``')).toEqual(['`'])
  expect(raw('`open')).toEqual(['`', 'o', 'p', 'e', 'n'])
  expect(raw('``ok``')).toEqual(['`', 'ok'])
  expect(raw('`#`##')).toEqual(['#'])
  expect(raw('\\n')).toEqual(['\\', 'n'])
})

it('distinguishes whitespace from literal glyphs even when the preview looks the same', () => {
  expect(delimiterTokens('\n↵\t\r \f\v`\r\n`')).toEqual([
    { raw: '\n', display: '↵' },
    { raw: '↵', display: '↵' },
    { raw: '\t', display: '⇥' },
    { raw: '\r', display: '␍' },
    { raw: ' ', display: '␣' },
    { raw: '\f', display: '␌' },
    { raw: '\v', display: '␋' },
    { raw: '\r\n', display: '␍↵' },
  ])
})
