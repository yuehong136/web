import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getCitationNumber,
  getSourceBadge,
  getSourceTitle,
  parseCitationIds,
} from '../citation-utils'
import { prepareAnswer } from '@/utils/message-utils'
import { withoutPartialCitation } from '@/utils/reference-utils'
import type { ReferenceChunk } from '@/utils/reference-replacer'

const chunk = (id: string, extra: Partial<ReferenceChunk> = {}) =>
  ({ id, content: id, ...extra }) satisfies ReferenceChunk

test('cited chunks follow first citation order, once each, and ignore unknown ids', () => {
  const references = [chunk('a'), chunk('b'), chunk('c')]
  assert.deepEqual(
    prepareAnswer('x[ID:2] y[ID:0][ID:2] z[ID:9]', references).cited.map(
      (item) => item.id,
    ),
    ['c', 'a'],
  )
  assert.deepEqual(prepareAnswer('no markers', references).cited, [])
})

test('keyed references resolve by their key and keep their own numbers', () => {
  const references = [
    chunk('a', { reference_index: 4, reference_key: '4' }),
    chunk('b', { reference_index: 7, reference_key: '7' }),
  ]
  const cited = prepareAnswer('[ID:7] then [ID:0]', references).cited
  // [ID:0] has no keyed chunk: no positional fallback to another chunk
  assert.deepEqual(
    cited.map((item) => item.id),
    ['b'],
  )
  assert.equal(getCitationNumber(cited[0], references), 7)
  const plain = [chunk('y'), chunk('x')]
  assert.equal(getCitationNumber(plain[1], plain), 2)
})

test('source badges name the file type, web results and unnamed chunks', () => {
  assert.equal(getSourceBadge(chunk('a', { document_name: 'Plan.pdf' })), 'PDF')
  assert.equal(
    getSourceBadge(chunk('a', { url: 'https://example.com', dataset_id: '' })),
    'WEB',
  )
  assert.equal(getSourceBadge(chunk('a', { doc_type: 'image' })), 'IMG')
  assert.equal(getSourceBadge(chunk('a')), 'DOC')
})

test('back-to-back citations become one marker; code and spaced citations stay apart', () => {
  const markdown = prepareAnswer(
    'a[ID:0][ID:1][ID:0]. b [ID:2] [ID:3] `[ID:4][ID:5]`',
    [],
  )
  assert.equal(
    markdown.parts[0],
    'a.<inline-citation>0,1,0</inline-citation> b <inline-citation>2</inline-citation> <inline-citation>3</inline-citation> `[ID:4][ID:5]`',
  )
  // Sentence punctuation moves in front of the chip so it never wraps alone.
  assert.equal(
    prepareAnswer('遗忘[ID:0]。下一句[ID:1][ID:2]，', []).parts[0],
    '遗忘。<inline-citation>0</inline-citation>下一句，<inline-citation>1,2</inline-citation>',
  )
  assert.deepEqual(parseCitationIds('0,1,0'), ['0', '1', '0'])
  assert.deepEqual(parseCitationIds(' 7 '), ['7'])
  // A superscript that is not a citation list is left to render as written
  assert.equal(parseCitationIds('2nd'), null)
  assert.equal(parseCitationIds(''), null)
})

test('the space before a marker goes when punctuation closes the claim', () => {
  const text = (content: string) =>
    prepareAnswer(content, []).parts[0].replace(
      /<inline-citation>([\d,]+)<\/inline-citation>/g,
      '($1)',
    )
  for (const [content, shown] of [
    ['It takes 17 days [ID:0].', 'It takes 17 days.(0)'],
    [
      'It takes **17 days** [ID:0][ID:1], then',
      'It takes **17 days**,(0,1) then',
    ],
    ['one  [ID:0]; two\t[ID:1]?', 'one;(0) two?(1)'],
    // Chips side by side follow one claim, and so does its full stop.
    ['days [ID:0] [ID:1] [ID:2]. Next', 'days.(0) (1) (2) Next'],
    ['days [ID:0]. Next [ID:1].', 'days.(0) Next.(1)'],
    ['共 17 天 [ID:0]。', '共 17 天。(0)'],
    ['共 17 天[ID:0]。然后 [ID:1] 继续', '共 17 天。(0)然后 (1) 继续'],
    // Nothing closes the claim: the words keep their space.
    ['17 days [ID:0] and more', '17 days (0) and more'],
    ['17 days [ID:0]', '17 days (0)'],
    // Line breaks, bullets, headings and code are Markdown, not a gap.
    ['one  \n[ID:0].', 'one  \n.(0)'],
    ['one [ID:0].  \ntwo', 'one.(0)  \ntwo'],
    ['one\n  [ID:0].', 'one\n  .(0)'],
    ['- [ID:0].\n1. [ID:1].', '- .(0)\n1. .(1)'],
    ['## [ID:0]: more', '## :(0) more'],
    ['见 https://a.cn/b [ID:0]。', '见 https://a.cn/b 。(0)'],
    ['See [b](https://a.cn/b) [ID:0].', 'See [b](https://a.cn/b).(0)'],
    ['`a [ID:0].` b [ID:1].', '`a [ID:0].` b.(1)'],
    ['```\na [ID:0].\n```\nb [ID:1].', '```\na [ID:0].\n```\nb.(1)'],
  ])
    assert.equal(text(content), shown, content)
})

test('a streaming answer never leaves a gap before its punctuation', () => {
  const answer = 'It takes 17 days [ID:0] [ID:1]. Then **nine** [ID:2], more.'
  for (let end = 0; end <= answer.length; end++) {
    const shown = prepareAnswer(
      withoutPartialCitation(answer.slice(0, end)),
      [],
    ).parts[0]
    assert.doesNotMatch(shown, /[ \t][.,]/, answer.slice(0, end))
  }
})

test('pictures shown in the text come after the full stop of their claim', () => {
  const picture = (id: string) =>
    chunk(id, { doc_type: 'image', image_id: `kb-${id}` })
  assert.deepEqual(
    prepareAnswer('See both [ID:0][ID:1]. Next', [picture('a'), picture('b')])
      .parts,
    ['See both.', ' Next'],
  )
})

test('chips show the document name without its extension', () => {
  assert.equal(getSourceTitle('检索白皮书 v2.pdf'), '检索白皮书 v2')
  assert.equal(getSourceTitle('README'), 'README')
  assert.equal(getSourceTitle('.env'), '.env')
})

test('image groups split only at real markers and preserve literal placeholders', () => {
  const references = [
    chunk('a', { doc_type: 'image', image_id: 'kb-a' }),
    chunk('b', { doc_type: 'image', image_id: 'kb-b' }),
  ]
  const example =
    '`[ID:0][ID:1]` `<carousel-placeholder></carousel-placeholder>`'
  const prepared = prepareAnswer(
    `${example} before[ID:1][ID:0]after`,
    references,
  )
  assert.deepEqual(prepared.parts, [`${example} before`, 'after'])
  assert.deepEqual(prepared.cited, [references[1], references[0]])
  assert.deepEqual(prepared.figures, [[references[1], references[0]]])
})

test('a picture stands in the text or after it, never twice', () => {
  const picture = (id: string, image = `kb-${id}`) =>
    chunk(id, { doc_type: 'image', image_id: image })
  const references = [
    picture('a'),
    picture('b'),
    picture('c'),
    // Another passage about the first picture, and one without a file.
    picture('d', 'kb-a'),
    chunk('e', { doc_type: 'image' }),
    chunk('f', { image_id: 'kb-f' }),
  ]
  const [a, b, c] = references
  const inText = prepareAnswer('see[ID:0][ID:1][ID:0] and[ID:2]', references)
  assert.deepEqual(inText.figures, [[a, b]])
  assert.deepEqual(inText.furtherFigures, [c])
  // Two passages with one picture show it once; text chunks are not pictures.
  const after = prepareAnswer('x[ID:3] y[ID:0] z[ID:5]', references)
  assert.deepEqual(after.figures, [])
  assert.deepEqual(after.furtherFigures, [references[3]])
  // Without a file there is nothing to show: the markers stay citations.
  const missing = prepareAnswer('x[ID:4][ID:4]', references)
  assert.deepEqual(missing.figures, [])
  assert.deepEqual(missing.furtherFigures, [])
  assert.match(missing.parts[0], /<inline-citation>4,4</)
  // The answer embeds it itself.
  assert.deepEqual(
    prepareAnswer('![](/v1/image/kb-c) [ID:2]', references).furtherFigures,
    [],
  )
})
