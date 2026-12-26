import { expect, it } from 'vitest'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { collectEvidence, withEvidenceDocuments } from '../search-evidence'

const chunk = (id: string, partial: Partial<ReferenceChunk> = {}) => ({
  id,
  content: id,
  document_id: `doc-${id}`,
  document_name: `${id}.pdf`,
  ...partial,
})
const listed = ({ passages }: ReturnType<typeof collectEvidence>) =>
  passages.map(({ chunk: { id }, number }) => [id, number])

it('numbers a passage as the text does, cited ones first, and lists each passage once', () => {
  // The answer had [a, b, c, d]; the search ranked them differently, found two
  // it did not have, and returned no `d`, which the answer cites.
  const answer = ['a', 'b', 'c', 'd'].map((id) => chunk(id))
  const hits = ['x', 'c', 'a', 'y', 'b'].map((id) => chunk(id))
  const evidence = collectEvidence(
    'So [ID:3], and so [ID:0][ID:3].',
    answer,
    hits,
  )
  expect(listed(evidence)).toEqual([
    ['a', 1],
    ['d', 4],
    ['x', undefined],
    ['c', undefined],
    ['y', undefined],
    ['b', undefined],
  ])
  // The panel gets the same passages: the answer's own first, or its numbers
  // would point to others.
  expect(evidence.references).toEqual([...answer, hits[0], hits[3]])
  expect(evidence.references[3]).toBe(answer[3])
  expect(evidence.cited).toEqual([answer[3], answer[0]])
  expect(evidence.passages).toHaveLength(evidence.references.length)
  expect(evidence.settled).toBe(true)
})

it('keeps the numbers a protocol gives its sources', () => {
  const answer = [
    chunk('a', { reference_index: 7, reference_key: '4' }),
    chunk('b', { reference_index: 2, reference_key: '9' }),
  ]
  expect(
    listed(collectEvidence('One [ID:4], two [ID:9].', answer, [])),
  ).toEqual([
    ['b', 2],
    ['a', 7],
  ])
})

it('shows the words the search matched on the answer’s copy of a passage', () => {
  const hit = chunk('a', { highlight: 'an <em>a</em>' })
  const own = chunk('a')
  const [passage] = collectEvidence('[ID:0]', [own], [hit]).passages
  expect(passage).toEqual({ chunk: own, number: 1, highlight: hit.highlight })
  expect(passage.chunk).toBe(own)
})

it('says nothing about citations before the answer’s sources are known', () => {
  const hits = [chunk('a')]
  expect(collectEvidence(null, [], hits)).toMatchObject({
    cited: [],
    settled: false,
  })
  // The answer cites something that never arrived.
  expect(collectEvidence('See [ID:0].', [], hits).settled).toBe(false)
  expect(collectEvidence('No sources needed.', [], hits).settled).toBe(true)
  // An example of a marker is not a citation.
  const example = collectEvidence('Write `[ID:0]`.', [chunk('b')], hits)
  expect(example.cited).toEqual([])
  expect(example.settled).toBe(true)
})

it('offers the documents only the answer drew on, and the same list when there are none', () => {
  const documents = [{ doc_id: 'doc-a', doc_name: 'a.pdf', count: 12 }]
  expect(withEvidenceDocuments(documents, [chunk('a')])).toBe(documents)
  expect(
    withEvidenceDocuments(documents, [
      chunk('a'),
      chunk('b'),
      chunk('c', { document_id: 'doc-b', document_name: 'b.pdf' }),
      chunk('web', { document_id: undefined }),
    ]),
  ).toEqual([...documents, { doc_id: 'doc-b', doc_name: 'b.pdf', count: 2 }])
})
