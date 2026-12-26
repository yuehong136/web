import { expect, it } from 'vitest'
import { parseResearchLog } from '../parse-research-log'

// The sentences of tree_structured_query_decomposition_retrieval.py, with the
// line breaks MessageParts makes of its <br/>.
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
