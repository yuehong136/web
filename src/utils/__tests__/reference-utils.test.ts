import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  hasCitationMarkers,
  withoutCitationMarkers,
  withoutPartialCitation,
} from '../reference-utils'

test('drops only an unfinished citation marker at the end of streaming text', () => {
  for (const tail of ['[', '[I', '[ID', '[ID:', '[ID:1', '[ID:12'])
    assert.equal(withoutPartialCitation(`Claim ${tail}`), 'Claim ')
  // Complete markers and brackets earlier in the text stay.
  assert.equal(
    withoutPartialCitation('Claim [ID:1] and [link](x)'),
    'Claim [ID:1] and [link](x)',
  )
  assert.equal(withoutPartialCitation('A [ID:1] b'), 'A [ID:1] b')
})

test('recognises complete citation markers only', () => {
  assert.equal(hasCitationMarkers('Claim [ID:0].'), true)
  assert.equal(hasCitationMarkers('Claim [ID:'), false)
  assert.equal(hasCitationMarkers('No citations'), false)
})

test('code examples, fenced streams and escaped brackets do not cite sources', () => {
  for (const example of [
    '`[ID:0]`',
    '``a ` [ID:1] ` b``',
    '```ts\nconst source = "[ID:0]"\n```',
    '~~~md\n[ID:0]\n~~~',
    '> ```\n> [ID:1]\n> ```',
    '\\[ID:2]',
  ]) {
    assert.equal(hasCitationMarkers(example), false, example)
    assert.equal(hasCitationMarkers(`${example}\nNext [ID:3]`), true, example)
  }
  assert.equal(hasCitationMarkers('````md\n```\n[ID:1]'), false)
  assert.equal(hasCitationMarkers('a stray ` in the claim [ID:1]'), true)
})

test('plain preview hides only the citations shown in the full answer', () => {
  assert.equal(
    withoutCitationMarkers('a[ID:0][ID:1] `[ID:2]` b[ID:3].'),
    'a `[ID:2]` b.',
  )
  assert.equal(
    withoutCitationMarkers('17 days [ID:0] [ID:1]. Then [ID:2] nine [ID:3], x'),
    '17 days. Then  nine, x',
  )
})

test('only claims outside HTML code and indented Markdown can cite a passage', () => {
  for (const example of [
    '<code class="language-ts">[ID:0]</code>',
    '<PRE>\n<code>[ID:0]</code>\n[ID:1]\n</PRE>',
    '\n    [ID:0]',
    'Example:\r\n\r\n    [ID:0]',
    '    one [ID:0]\n    two [ID:1]',
    'Example:\n\n\t[ID:0]\n\n    [ID:1]',
  ]) {
    assert.equal(hasCitationMarkers(example), false, example)
    assert.equal(
      withoutCitationMarkers(example + '\n\nClaim [ID:2]'),
      example + '\n\nClaim ',
    )
  }
  assert.equal(hasCitationMarkers('Before\n    continuation [ID:2]'), true)
  assert.equal(hasCitationMarkers('<code>[ID:1]'), false)
  assert.equal(hasCitationMarkers('`<pre>` then [ID:1]'), true)
})
