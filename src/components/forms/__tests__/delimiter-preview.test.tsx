import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import '@/locales/i18n'
import { serializeTokenChunkerFormForDsl } from '@/pages/agent/form/token-chunker/utils'
import { DelimiterPreview } from '../delimiter-preview'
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

it('shows a single newline and a whole literal while the canvas sends independent items', () => {
  const literal = '`段\r\n落`'
  const node = document.createElement('div')
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const root = createRoot(node)
  act(() => root.render(<DelimiterPreview value={literal + '\r\n\n'} />))
  const labels = Array.from(node.querySelectorAll('output code'), (code) => [
    code.textContent,
    code.getAttribute('title'),
  ])
  act(() => root.unmount())
  expect(labels).toEqual([
    ['段↵落', JSON.stringify('段\n落')],
    ['↵', JSON.stringify('\n')],
  ])
  const data = serializeTokenChunkerFormForDsl({
    delimiter_mode: 'delimiter',
    delimiters: [{ value: literal }, { value: '\r\n' }, { value: 'END' }],
    enable_children: true,
    children_delimiters: [{ value: '`||`' }],
  })
  expect(data.delimiters).toEqual([literal, '\r\n', 'END'])
  expect(data.children_delimiters).toEqual(['`||`'])
  expect(data.delimiter_mode).toBe('delimiter')
})
