import { expect, it } from 'vitest'
import { detectKeyProvider } from '../provider-key-detect'

const available = ['OpenAI', 'Anthropic', 'OpenRouter', 'Gemini', 'DeepSeek']
const tail = 'x'.repeat(40)

it('names the provider of a key by its most specific prefix', () => {
  expect(detectKeyProvider('sk-ant-api03-' + tail, available)).toBe('Anthropic')
  expect(detectKeyProvider('sk-or-v1-' + tail, available)).toBe('OpenRouter')
  expect(detectKeyProvider('  sk-proj-' + tail + '\n', available)).toBe(
    'OpenAI',
  )
  expect(detectKeyProvider('AIza' + tail, available)).toBe('Gemini')
})

it('does not guess for shared prefixes, short text, sentences or unlisted providers', () => {
  // A bare "sk-" is used by OpenAI, DeepSeek, Moonshot and others.
  expect(detectKeyProvider('sk-' + tail, available)).toBeNull()
  expect(detectKeyProvider('sk-ant-short', available)).toBeNull()
  expect(
    detectKeyProvider('sk-ant- pasted with words ' + tail, available),
  ).toBeNull()
  expect(detectKeyProvider('gsk_' + tail, available)).toBeNull()
  expect(detectKeyProvider('', available)).toBeNull()
})

it('returns the catalog spelling of the provider name', () => {
  expect(detectKeyProvider('sk-ant-' + tail, ['anthropic'])).toBe('anthropic')
})

it('recognises a Kling token only when Kling is available', () => {
  const key = 'api-key-kling-' + tail
  expect(detectKeyProvider(key, ['Kling'])).toBe('Kling')
  expect(detectKeyProvider(key, available)).toBeNull()
})
