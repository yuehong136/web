import { expect, it } from 'vitest'
import {
  clipQuote,
  QUOTE_LIMIT,
  reopenQuestion,
  splitQuote,
  withQuote,
} from '../quoted-question'

it.each([
  ['住宿上限 600 元', '海外也适用吗？'],
  [
    '第一行\n\n> 里面也有引用\n第三行',
    '为什么？\n\n> 我自己引用的一行\n\n再问一句',
  ],
])('takes apart what it put together', (quote, question) => {
  const message = withQuote(quote, question)
  expect(message.startsWith('> ')).toBe(true)
  expect(splitQuote(message)).toEqual({ quote, question })
})

it('sends no quote without a question, and no empty one', () => {
  expect(withQuote('段落', '  ')).toBe('  ')
  expect(withQuote('', '问题')).toBe('问题')
})

it.each([
  '普通问题',
  '> 只有引用',
  '> 引用后面没有空行\n问题',
  '>>> print(1)\n\n这段代码是什么意思？',
  '问题\n\n> 引用在后面\n\n结尾',
  '',
])('leaves other messages alone: %j', (content) => {
  expect(splitQuote(content)).toEqual({ quote: '', question: content })
})

it('limits a long selection without cutting a character in half', () => {
  expect(clipQuote('  短句 ')).toBe('短句')
  const clipped = clipQuote('😀'.repeat(QUOTE_LIMIT + 1))
  expect(Array.from(clipped)).toHaveLength(QUOTE_LIMIT)
  expect(clipped.endsWith('😀…')).toBe(true)
})

it('takes a message back into a draft without losing either quote', () => {
  const message = withQuote('甲', '问甲')
  expect(reopenQuestion(message, {})).toEqual({ quote: '甲', text: '问甲' })
  expect(reopenQuestion(message, { text: '后写的' })).toEqual({
    quote: '甲',
    text: '问甲\n\n后写的',
  })
  expect(reopenQuestion(message, { quote: '乙', text: '问乙' })).toEqual({
    quote: '乙',
    text: '> 甲\n\n问甲\n\n问乙',
  })
  // The same passage twice is still one quote.
  expect(reopenQuestion(message, { quote: '甲', text: '再问' })).toEqual({
    quote: '甲',
    text: '问甲\n\n再问',
  })
  expect(reopenQuestion('没有引用', { quote: '乙' })).toEqual({
    quote: '乙',
    text: '没有引用',
  })
})
