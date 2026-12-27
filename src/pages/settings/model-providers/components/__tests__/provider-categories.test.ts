import { expect, it } from 'vitest'
import { providerCategory } from '../provider-categories'

it('groups catalog names by kind of vendor, ignoring case', () => {
  expect(providerCategory('Kling')).toBe('china')
  expect(providerCategory('GreenPT')).toBe('international')
  expect(providerCategory('OpenAI')).toBe('international')
  expect(providerCategory('Tongyi-Qianwen')).toBe('china')
  expect(providerCategory('OpenRouter')).toBe('aggregator')
  expect(providerCategory('siliconflow')).toBe('aggregator')
  expect(providerCategory('OpenAI-API-Compatible')).toBe('local')
  expect(providerCategory('PaddleOCR')).toBe('parsing')
})

it('keeps unknown providers visible under "other"', () => {
  expect(providerCategory('Brand New Vendor')).toBe('other')
  expect(providerCategory('')).toBe('other')
})
