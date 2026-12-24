import assert from 'node:assert/strict'
import test from 'node:test'
import { speakableText } from '../speakable-text'

const cases: [string, string, string][] = [
  ['plain text', '订单已发货，预计周二送达。', '订单已发货，预计周二送达。'],
  [
    'citations and emphasis',
    'It ships **today** [ID:0][ID:12], and _not_ later ##3$$.',
    'It ships today, and not later.',
  ],
  [
    'headings, lists, tasks and quotes',
    '## Steps\n\n- [x] Open *the* box\n* Read `README`\n1. Press start\n> A note\n\n---\nDone',
    'Steps\nOpen the box\nRead README\n1. Press start\nA note\nDone',
  ],
  [
    'links, pictures and HTML',
    'See [the guide](https://example.com/a_(b)) ![chart](data:image/png;base64,AA)<br/>now<!-- hidden -->',
    'See the guide now',
  ],
  [
    'code, also when it is cut off',
    'Before\n```ts\nconst a = 1\n```\nBetween\n~~~\nx\n~~~\nAfter\n```py\nprint(1)',
    'Before\nBetween\nAfter',
  ],
  [
    'a table by its cells',
    '| Name | Price |\n| :--- | ---: |\n| Tea | $3 |\n| Milk | $5 |',
    'Name, Price\nTea, $3\nMilk, $5',
  ],
  ['reasoning', '<think>Which page?</think>It is page 3.', 'It is page 3.'],
  [
    'what only looks like Markdown',
    '3 * 4 * 5 = 60, snake_case_name, a < b, 1\\. no list',
    '3 * 4 * 5 = 60, snake_case_name, a < b, 1. no list',
  ],
  [
    'an answer that is only a picture',
    '![chart](https://example.com/a.png)',
    '',
  ],
]
for (const [name, answer, spoken] of cases)
  test(`reads ${name}`, () => assert.equal(speakableText(answer), spoken))
