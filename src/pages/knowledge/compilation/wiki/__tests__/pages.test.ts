import { expect, it } from 'vitest'
import type { Article, ArtifactItem } from '@/api/knowledge-compilation'
import {
  articleBody,
  filterTopics,
  groupTopics,
  isSinglePage,
  linkedPage,
  pageKey,
  pageSummary,
  readHit,
  readPageKey,
} from '../pages'
import { readBuild } from '../use-build'

const page = (title: string, topic = title, summary = ''): ArtifactItem => ({
  page_type: 'concept',
  slug: `concept/${title}`,
  title,
  topic,
  summary,
})

it('names a page by type and slug, whether or not the slug repeats the type', () => {
  expect(pageKey({ page_type: 'concept', slug: 'concept/a/b' })).toBe(
    'concept/a/b',
  )
  expect(pageKey({ page_type: 'concept', slug: 'a' })).toBe('concept/a')
  expect(readPageKey('concept/a/b')).toMatchObject({
    page_type: 'concept',
    slug: 'concept/a/b',
  })
  for (const broken of ['', 'concept', '/a', 'concept/'])
    expect(readPageKey(broken)).toBeNull()
})

it('groups pages by topic, opening with the page the topic is named after', () => {
  const topics = groupTopics(
    [
      page('Zebra', 'Search'),
      page('Search'),
      page('Alone'),
      page('Legacy', ''),
    ],
    'en',
  )
  expect(topics.map(({ name }) => name)).toEqual(['Alone', 'Legacy', 'Search'])
  expect(topics[2].pages.map(({ title }) => title)).toEqual(['Search', 'Zebra'])
  expect(topics.map(isSinglePage)).toEqual([true, true, false])
})

it('narrows the list by topic, title and summary without regard to case', () => {
  const topics = groupTopics(
    [page('Rerank', 'Search', 'Orders candidates'), page('Recall', 'Search')],
    'en',
  )
  const titles = (text: string) =>
    filterTopics(topics, text).flatMap(({ pages }) =>
      pages.map(({ title }) => title),
    )
  expect(titles(' CANDIDATES ')).toEqual(['Rerank'])
  expect(titles('search')).toHaveLength(2)
  expect(titles('nothing')).toEqual([])
  expect(filterTopics(topics, '  ')).toBe(topics)
})

it('drops only a first heading that repeats the title', () => {
  expect(articleBody('Search', '\n# search \n\nText')).toBe('\nText')
  expect(articleBody('Search', '# Search #\nText')).toBe('Text')
  expect(articleBody('Search', '# Other\nText')).toBe('# Other\nText')
  expect(articleBody('Search', 'Text\n# Search\n')).toBe('Text\n# Search\n')
})

it('shows a summary only where the text does not begin with it', () => {
  const summary = (text: string, content: string) =>
    pageSummary({
      ...page('Recall', 'Search', text),
      content_md_rendered: content,
    } as Article)
  const lead =
    'Finds **more** with [keywords](artifact/kb/concept/keywords) too.'
  expect(summary(lead, '# Recall\n\n## Steps\n\nFirst this.')).toBe(
    'Finds more with keywords too.',
  )
  // The first paragraph, as the server takes it: also under a heading, over
  // several lines, and cut off in the middle of a link.
  for (const text of [lead, lead.slice(0, 20), lead.slice(0, 50)])
    expect(
      summary(
        text,
        `# Recall\n\n## What it does\n\n${lead.replace(' too', '\ntoo')}`,
      ),
    ).toBe('')
  expect(summary('Finds more [1]', 'Finds more [1]\nand faster.')).toBe('')
  // Without a paragraph the server repeats the title.
  expect(summary('Recall', '# Recall')).toBe('')
  expect(summary('', 'Text')).toBe('')
})

it('reads a part of a document structure as words, and other text as it is', () => {
  const read = (content: string, title = 'Knowledge graph') =>
    readHit({ title, content, compile_kwd: 'dataset_nav' })
  expect(
    read('{"type":"concept","name":"Recall","description":"Finds more"}'),
  ).toEqual({ title: 'Recall', content: 'Finds more' })
  expect(
    read('{"type":"supports","source":"Recall","target":"Rerank"}'),
  ).toEqual({ title: 'Recall → Rerank', content: 'supports' })
  expect(
    read('{"timestamp":"2026-03-05","event":["Launch"],"chunk_id":"c1"}'),
  ).toEqual({ title: 'Knowledge graph', content: '2026-03-05 · Launch' })
  for (const text of ['A summary.', '{"name":"cut o', '12', 'null'])
    expect(read(text)).toEqual({ title: 'Knowledge graph', content: text })
  // The name of the kind is none to show.
  expect(read('A summary.', 'dataset_nav').title).toBe('')
})

it('follows links to pages of this knowledge base only', () => {
  expect(linkedPage('artifact/kb/concept/a%20b', 'kb')).toBe('concept/a b')
  expect(linkedPage('/artifact/kb/concept/a#part', 'kb')).toBe('concept/a')
  expect(linkedPage('./concept/a', 'kb')).toBe('concept/a')
  for (const other of [
    'artifact/other/concept/a',
    'https://example.com/artifact/kb/concept/a',
    '//example.com/concept/a',
    '../concept/a',
    'javascript:alert(1)',
    'artifact/kb/',
    'artifact/kb/%E0%A4%A',
  ])
    expect(linkedPage(other, 'kb')).toBeNull()
})

it('tells a stopped, a failed, an emptied and an outdated build apart', () => {
  const read = (progress?: number, more = {}) =>
    readBuild({ progress, empty: false, changed: 0, ...more })
  expect(read(undefined, { empty: true })).toBe('none')
  expect(read(0.4, { empty: true, changed: 3 })).toBe('running')
  expect(read(-1, { message: 'Pause requested; waiting.' })).toBe('stopped')
  expect(read(-1, { message: 'boom' })).toBe('failed')
  expect(read(1, { empty: true })).toBe('gone')
  expect(read(1, { changed: 1 })).toBe('stale')
  expect(read(1)).toBe('done')
})
