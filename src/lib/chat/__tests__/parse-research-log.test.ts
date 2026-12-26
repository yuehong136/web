import { expect, it } from 'vitest'
import { parseResearchLog } from '../parse-research-log'

// Persisted per-query logs have line breaks after the <br/> conversion.
const LOG = [
  'Searching by `2026 差旅住宿标准`...',
  'Retrieval 12 results in 1834.6ms',
  'Checking the sufficiency for retrieved information.',
  'Next step is to search for the following questions:\n - 省会城市住宿上限是多少\n - 海外出差是否适用同一标准',
  'Searching by `省会城市住宿上限`...',
  "Searching by `the traveller's limit abroad`...",
  'Retrieval 0 results in 88.2ms',
  "Yes, the retrieved information is sufficient for '省会城市的'上限''.",
].join('\n')

it('reads every sentence the service writes, in the order it came', () => {
  const log = parseResearchLog(`${LOG}\n`)
  expect(log.steps).toEqual([
    { kind: 'search', query: '2026 差旅住宿标准' },
    { kind: 'found', count: 12, milliseconds: 1834.6 },
    { kind: 'check' },
    {
      kind: 'questions',
      questions: ['省会城市住宿上限是多少', '海外出差是否适用同一标准'],
    },
    { kind: 'search', query: '省会城市住宿上限' },
    { kind: 'search', query: "the traveller's limit abroad" },
    { kind: 'found', count: 0, milliseconds: 88.2 },
    { kind: 'enough', question: "省会城市的'上限'" },
  ])
  expect(log).toMatchObject({
    searches: 3,
    passages: 12,
    latestQuery: "the traveller's limit abroad",
  })
})

it('keeps lines it does not know as they are, together', () => {
  const log = parseResearchLog(
    'Searching 2 knowledge bases\n  - 差旅制度\n\nSearching by `上限`...\nRetrieval many results\n - not a question',
  )
  expect(log.steps).toEqual([
    { kind: 'text', text: 'Searching 2 knowledge bases\n  - 差旅制度' },
    { kind: 'search', query: '上限' },
    { kind: 'text', text: 'Retrieval many results\n - not a question' },
  ])
  expect(log.passages).toBe(0)
  expect(parseResearchLog('')).toEqual({ steps: [], searches: 0, passages: 0 })
})

it('localizes research stages without presenting planned targets as completed searches', () => {
  const log = parseResearchLog(
    [
      'Searching sources.',
      'Planning follow-up searches.',
      'Checking 2 search targets (round 1).',
      'Checking sources and coverage.',
      'Checking 1 search target (round 2).',
      'Research time limit reached. Using available sources.',
    ].join('\n'),
  )
  expect(log).toEqual({
    searches: 0,
    passages: 0,
    steps: [
      { kind: 'sources' },
      { kind: 'plan' },
      { kind: 'targets', count: 2, round: 1 },
      { kind: 'check' },
      { kind: 'targets', count: 1, round: 2 },
      { kind: 'limit' },
    ],
  })
  const unexpected = 'Checking 0 search targets (round 1).'
  expect(parseResearchLog(unexpected).steps).toEqual([
    { kind: 'text', text: unexpected },
  ])
})

it('keeps tool activity separate from searches and covers empty, partial and time-limited outcomes', () => {
  const log = parseResearchLog(
    [
      '[Direct search] Looking for matching passages.',
      '[Hybrid search] Searching the knowledge base.',
      '[BM25 search] Searching by keyword.',
      '[Vector search] Searching by meaning.',
      '[Structured search] Checking table data.',
      '[Web search] Searching the web.',
      '[Dataset navigation] Locating relevant documents.',
      '[Catalog navigation] Reading the document outline.',
      '[Mindmap navigation] Following the mind map.',
      '[Graph exploration] Following knowledge graph links.',
      '[Source inspection] Checking nearby passages.',
      '[Source inspection] Comparing passages.',
      '[Source inspection] Finding terms in passages.',
      '[Agentic research] Reusing earlier results.',
      '[Composing the answer] No matching passages found.',
      '[Composing the answer] Some questions remain unresolved.',
      '[Agentic research] Research time limit reached. Using available sources.',
    ].join('\n'),
  )
  expect(log).toEqual({
    searches: 0,
    passages: 0,
    steps: [
      ...[
        'direct',
        'knowledge',
        'keyword',
        'semantic',
        'table',
        'web',
        'dataset',
        'catalog',
        'mindMap',
        'graph',
        'nearby',
        'compare',
        'find',
        'reuse',
        'empty',
        'partial',
      ].map((operation) => ({ kind: 'activity', operation })),
      { kind: 'limit' },
    ],
  })
})
