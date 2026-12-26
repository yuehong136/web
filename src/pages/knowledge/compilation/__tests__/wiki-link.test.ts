import { expect, it } from 'vitest'
import { wikiLink } from '../wiki-link'

it.each([
  'entity/Sun',
  '/entity/Sun',
  './entity/Sun',
  'artifact/kb/entity/Sun',
  '/artifact/kb/entity/Sun',
])('resolves wiki path %s only within the same dataset', (href) => {
  expect(wikiLink(href, 'kb')).toEqual({
    page_type: 'entity',
    slug: 'Sun',
    title: 'Sun',
  })
})
it('accepts encoded non-Latin slugs', () => {
  expect(wikiLink('concept/%E5%A4%AA%E9%98%B3', 'kb')?.slug).toBe('太阳')
})
it.each([
  '',
  'https://external.invalid/entity/Sun',
  '//evil/entity/Sun',
  'javascript:entity/Sun',
  '#entity/Sun',
  'entity/Sun#part',
  'entity/Sun?query',
  'entity/%2e%2e',
  'entity/..',
  'entity/%5C',
  'entity/a%2fb',
  'entity/%252f',
  'entity/%00',
  'entity/%',
  'artifact/other/entity/Sun',
  'topic/Sun',
  '../concept/Sun',
])('keeps unsupported links inert %s', (href) => {
  expect(wikiLink(href, 'kb')).toBeNull()
})
