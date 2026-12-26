import { expect, it } from 'vitest'
import { Marked } from 'marked'
import { answerToMarkdown } from '../answer-markdown'

const convert = (answer: string) =>
  answerToMarkdown(answer, 4, (id) => Number(id) + 1)
/** What a viewer that allows raw HTML and every link makes of the export. */
const asPage = (answer: string) =>
  new DOMParser().parseFromString(
    `<body>${new Marked().parse(convert(answer)) as string}`,
    'text/html',
  ).body

it('keeps the structure of an answer', () => {
  const answer = `# Findings

Revenue **grew 12%** and *costs* fell~~, slightly~~.
A second line with \`a|b\`.

## Detail

1. First
   - nested **point**
   - another
2. Second

- [x] done
- [ ] open

| Year | Share \\| rate |
| :--- | ---: |
| 2025 | **4.1** \`x\\|y\` |

> Quoted
> text

---

\`\`\`ts
const a = '<b>' // [ID:0]
\`\`\`
`
  expect(convert(answer)).toBe(`#### Findings

Revenue **grew 12%** and *costs* fell~~, slightly~~.${'  '}
A second line with \`a|b\`.

##### Detail

1. First
   - nested **point**
   - another
2. Second

- [x] done
- [ ] open

| Year | Share \\| rate |
| :--- | ---: |
| 2025 | **4.1** \`x\\|y\` |

> Quoted${'  '}
> text

***

\`\`\`ts
const a = '<b>' // [ID:0]
\`\`\``)
  const page = asPage(answer)
  expect(page.querySelectorAll('ol > li > ul > li')).toHaveLength(2)
  expect(page.querySelectorAll('td')).toHaveLength(2)
  expect(page.querySelectorAll('input[type="checkbox"]')).toHaveLength(2)
  expect(page.querySelector('code.language-ts')?.textContent).toContain('<b>')
})

it('keeps headings below the ones of the document, with their distances', () => {
  expect(convert('### A\n\n#### B')).toBe('#### A\n\n##### B')
  expect(convert('# A\n\n##### B')).toBe('#### A\n\n###### B')
})

it('writes the number of a citation wherever the page shows one', () => {
  expect(
    convert(`**重点。**[ID:0]后文[ID:1][ID:2]

- 列表 [ID:3]

| 指标 | 来源 |
| --- | --- |
| 增长 | [ID:4] |

https://example.com/a[ID:5]`),
  ).toBe(`**重点。**[1]后文[2][3]

- 列表 [4]

| 指标 | 来源 |
| --- | --- |
| 增长 | [5] |

<https://example.com/a>[6]`)
  // Never the text of a link, whatever comes after it.
  expect(convert('See [ID:0](https://example.com)')).toContain('\\[1\\](')
  expect(asPage('[ID:0](javascript:alert(1))').querySelector('a')).toBeNull()
})

it('writes the number of a citation in a formula, and none into an address', () => {
  expect(convert('So $E = mc^2 [ID:0]$ and \\(a[ID:1](b)\\).')).toBe(
    'So $E = mc^2 [1]$ and $a[2] (b)$.',
  )
  expect(convert('$$\nx = 1 [ID:0]\n$$')).toBe('$$\nx = 1 [1]\n$$')
  expect(convert('[a](https://example.com/x[ID:0])')).toBe(
    '[a](https://example.com/x)',
  )
})

it('keeps web and mail links and makes text of all others', () => {
  const page = asPage(
    [
      '[Report](https://example.com/a_(b)?x=1&y=2 "title")',
      '[Mail](mailto:team@example.com)',
      '[open](javascript:alert(1))',
      '[open](JaVaScRiPt&#58;alert(1))',
      '[open](data:text/html,<script>alert(1)</script>)',
      '[open](vbscript:msgbox)',
      '[file](file:///etc/passwd)',
      '[ref]',
      '![chart](https://example.com/pixel.png)',
      '![](data:image/svg+xml;base64,AAAA)',
      '\n[ref]: javascript:alert(2)',
    ].join('\n\n'),
  )
  expect(
    [...page.querySelectorAll('a')].map((link) => link.getAttribute('href')),
  ).toEqual([
    'https://example.com/a_%28b%29?x=1&y=2',
    'mailto:team@example.com',
    'https://example.com/pixel.png',
  ])
  // Opening the file asks no server for anything.
  expect(page.querySelector('img')).toBeNull()
  expect(page.textContent).toContain('[open](javascript-blocked:alert(1))')
  expect(page.textContent).toContain('chart')
})

it.each([
  '<img src=x onerror=alert(1)>',
  '<script>alert(1)</script>',
  '<div>\n<iframe src="https://example.com"></iframe>\n</div>',
  'text <svg onload=alert(1)> more',
  '- item\n\n  <img src=x onerror=alert(1)>',
  '> <img src=x onerror=alert(1)>',
  '| a |\n| --- |\n| <img src=x onerror=alert(1)> |',
  '# <img src=x onerror=alert(1)>',
  '**<img src=x onerror=alert(1)>**',
  '[<img src=x onerror=alert(1)>](https://example.com)',
  '![<img src=x onerror=alert(1)>](https://example.com)',
  '$<img src=x onerror=alert(1)>$',
  '$$\n<img src=x onerror=alert(1)>\n\n<script>alert(1)</script>\n$$',
  '`` ` `` <img src=x onerror=alert(1)> `',
  '\\`<img src=x onerror=alert(1)>\\`',
  '\\<img src=x onerror=alert(1)>',
  '&lt;img src=x onerror=alert(1)&gt;',
  '```\n``` \n<img src=x onerror=alert(1)>',
  '```x" onload="alert(1)\ncode\n```',
  '~~~\n```\n<img src=x onerror=alert(1)>\n~~~',
  '- a\n\n      ```\n\n<img src=x onerror=alert(1)>',
  '<!-- hidden --> <img src=x onerror=alert(1)> <!-- <b> -->',
  '<sub onclick=alert(1)>2</sub>',
])('makes no element of the HTML in %j', (answer) => {
  const page = asPage(answer)
  expect(
    page.querySelector('img, script, iframe, svg, div, [onclick], [onload]'),
  ).toBeNull()
  expect(page.textContent).not.toContain('hidden')
})

it('ends a code block only where it ends', () => {
  const code = 'before\n```\n<img src=x>\n````\nafter'
  const page = asPage(`~~~md\n${code}\n~~~\n\nText`)
  expect(page.querySelector('pre')?.textContent).toBe(`${code}\n`)
  expect(page.querySelector('p')?.textContent).toBe('Text')
})

it('leaves formulas to viewers that know them, and plain signs to the others', () => {
  expect(convert('So $a_i < b$ costs $5 and \\(x^2\\).')).toBe(
    'So $a_i \\lt  b$ costs \\$5 and $x^2$.',
  )
  expect(convert('\\[\na < b\n\\]')).toBe('$$\na \\lt  b\n$$')
  expect(convert('H<sub>2</sub>O 与 10~20 元, C#, a_b, Done!')).toBe(
    'H<sub>2</sub>O 与 10\\~20 元, C\\#, a\\_b, Done\\!',
  )
})
