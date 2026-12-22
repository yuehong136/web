import { act } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import XMarkdown, { type XMarkdownProps } from '@ant-design/x-markdown'
import { Parser } from '@ant-design/x-markdown/es/XMarkdown/core'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BlockXMarkdown } from '../block-x-markdown'
import { createMarkdownBlockSplitter } from '../markdown-blocks'
import {
  getMarkdownStreamingOptions,
  markdownConfig,
  markdownStreamingComponents,
} from '../MarkdownCodeBlock'

// BlockXMarkdown renders a document block by block on the library's parser
// and renderer, which the package does not export from its root. Whatever
// it renders must be what the library's own component renders, for finished
// documents and at every step of a stream; a library upgrade that changes
// either side fails here.

vi.mock('../CodeBlock', () => ({
  CodeBlock: ({ code, language }: { code: string; language: string }) => (
    <pre data-language={language}>{code}</pre>
  ),
}))
vi.mock('../mermaid-diagram', () => ({
  MermaidDiagram: ({ code }: { code: string }) => (
    <pre data-mermaid>{code}</pre>
  ),
}))

/** Long enough that a block boundary after it is used. */
const prose = (topic: string) =>
  `${topic} keeps the answer tied to **source passages**, and the pipeline rewrites the question, runs a hybrid search, reranks the candidates and builds the prompt from the best of them with *metadata* and a [link](https://example.com/${topic}).`
const join = (...blocks: string[]) => blocks.join('\n\n') + '\n'

const DOCUMENT = join(
  prose('Retrieval'),
  '- a tight list\n- of three\n- items',
  prose('Lists'),
  '1. a loose list\n\n2. with a second item\n\n   and a paragraph inside it',
  prose('Quotes'),
  '> a quote\n> on two lines',
  prose('Tables'),
  '| Stage | Latency |\n| --- | --- |\n| Rewrite | 120 |\n| Rerank | 210 |',
  prose('Code'),
  '```ts\nconst a = 1\n\nconst b = 2\n```',
  prose('Tilde fences'),
  '~~~\n```\n\nnot a paragraph\n~~~',
  prose('Math'),
  '$$\na^2 + b^2\n\n= c^2\n$$',
  'Inline math $x + y$ and a citation<sup>1</sup> in a paragraph that is long enough to stand on its own as a block of the document, with `inline code` and a line\nbreak inside it.',
  '## A heading after text\nText right under the heading, without a blank line between them.',
  prose('Rules'),
  '---',
  prose('Indented code'),
  '    indented code\n\n    still code',
  prose('Closing'),
)
const DOCUMENTS = {
  blocks: DOCUMENT,
  html: join(
    prose('Before'),
    '<details>\n<summary>More</summary>\n\nInside the element.\n\n</details>',
    prose('After'),
    prose('Last'),
  ),
  definitions: join(
    prose('Before'),
    'A [reference link][ref] and a footnote[^1].',
    prose('After'),
    '[ref]: https://example.com/ref\n\n[^1]: The note.',
  ),
  openFenceInList: join(
    prose('Before'),
    '- item\n  ```js\n  code',
    'paragraph',
    '```py\nx = 1\n\ny = 2\n```',
    prose('After'),
  ),
}

const STATIC = { hasNextChunk: false }
const STREAMING = {
  hasNextChunk: true,
  incompleteMarkdown: 'complete' as const,
}
const TAIL = { ...STREAMING, tail: true }

// The two React roots allocate different trigger ids. Normalize their identity
// in document order, keeping duplicate ids, relationships and all other markup.
const markup = (host: HTMLElement) => {
  const ids = new Map<string, number>()
  return host.innerHTML.replace(/base-ui-_r_[a-z0-9]+_/g, (id) => {
    if (!ids.has(id)) ids.set(id, ids.size)
    return `base-ui-${ids.get(id)}`
  })
}

let hosts: HTMLDivElement[]
let roots: Root[]
const [library, blocks] = [0, 1]

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  hosts = [document.createElement('div'), document.createElement('div')]
  document.body.append(...hosts)
  roots = hosts.map((host) => createRoot(host))
})
afterEach(async () => {
  await act(async () => roots.forEach((root) => root.unmount()))
  hosts.forEach((host) => host.remove())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const render = (content: string, streaming: XMarkdownProps['streaming']) =>
  act(async () => {
    const shared = {
      paragraphTag: 'div' as const,
      config: markdownConfig,
      components: markdownStreamingComponents,
    }
    roots[library].render(
      <XMarkdown {...shared} streaming={streaming}>
        {content}
      </XMarkdown>,
    )
    roots[blocks].render(
      <BlockXMarkdown
        {...shared}
        streaming={streaming as Exclude<typeof streaming, boolean | undefined>}
        content={content}
      />,
    )
  })

it.each(Object.entries(DOCUMENTS))(
  'renders a finished document like the library: %s',
  async (_name, text) => {
    await render(text, STATIC)
    expect(markup(hosts[blocks])).toBe(markup(hosts[library]))
    expect(hosts[blocks].textContent?.length).toBeGreaterThan(200)
  },
)

it.each(Object.entries(DOCUMENTS))(
  'renders every step of a stream like the library: %s',
  async (name, text) => {
    // The comparison means something: the document really is cut up.
    const { markdownInstance } = new Parser({ markedConfig: markdownConfig })
    const pieces = createMarkdownBlockSplitter(markdownInstance)(text).length
    if (name === 'blocks') expect(pieces).toBeGreaterThan(20)
    if (name === 'html') expect(pieces).toBe(4)
    if (name === 'definitions') expect(pieces).toBe(1)
    for (let length = 11; length < text.length; length += 11) {
      await render(text.slice(0, length), STREAMING)
      expect(markup(hosts[blocks]), `at ${length}`).toBe(markup(hosts[library]))
    }
    // The blocks stay when the stream ends, and still match.
    await render(text, STATIC)
    expect(markup(hosts[blocks])).toBe(markup(hosts[library]))
  },
  30_000,
)

it('parses a document that never streamed in one piece', async () => {
  const parse = vi.spyOn(Parser.prototype, 'parse')
  await act(async () =>
    roots[blocks].render(
      <BlockXMarkdown
        config={markdownConfig}
        streaming={STATIC}
        content={DOCUMENT}
      />,
    ),
  )
  expect(parse.mock.calls.map(([source]) => source)).toEqual([DOCUMENT])
})

const CARET = '.xmd-tail, .chat-stream-caret'
const FADE = 'span[style*="x-markdown-fade-in"]'

/** Whether anything is written after the caret. */
const caretIsLast = (host: Element) => {
  const caret = host.querySelector(CARET)
  if (!caret) return false
  const after = document.createRange()
  after.setStartAfter(caret)
  after.setEndAfter(host.lastChild!)
  return after.toString().trim() === ''
}

/**
 * What the two renders have to agree on: the library's markup, with its
 * caret taken out where it is not at the end (it hangs on the last paragraph
 * while a table or a code block is written) and without the fade-in spans,
 * which follow mount order.
 */
const comparable = (host: HTMLElement) => {
  const copy = host.cloneNode(true) as HTMLElement
  if (!caretIsLast(copy)) copy.querySelector(CARET)?.remove()
  for (const span of copy.querySelectorAll(FADE))
    span.replaceWith(...span.childNodes)
  copy.normalize()
  return markup(copy)
}

it.each([
  ['the default caret', TAIL],
  ['the options the chat streams with', getMarkdownStreamingOptions(true)],
])(
  'shows the caret only at the end of the answer: %s',
  async (_name, streaming) => {
    let shown = 0
    let hidden = 0
    for (let length = 13; length < DOCUMENT.length; length += 13) {
      await render(DOCUMENT.slice(0, length), streaming)
      const carets = hosts[blocks].querySelectorAll(CARET)
      expect(carets.length).toBeLessThan(2)
      // There is one exactly when the library's is at the end.
      expect(carets.length === 1, `at ${length}`).toBe(
        caretIsLast(hosts[library]),
      )
      if (carets.length) expect(caretIsLast(hosts[blocks])).toBe(true)
      expect(comparable(hosts[blocks]), `at ${length}`).toBe(
        comparable(hosts[library]),
      )
      if (carets.length) shown += 1
      else if (hosts[library].querySelector(CARET)) hidden += 1
    }
    // Both cases came up: text being written, and a table or code block.
    expect(shown).toBeGreaterThan(20)
    expect(hidden).toBeGreaterThan(5)
    await render(DOCUMENT, getMarkdownStreamingOptions(false))
    expect(hosts[blocks].querySelector(CARET)).toBeNull()
    expect(markup(hosts[blocks])).toBe(markup(hosts[library]))
  },
  30_000,
)

it('fades in what the chat streams', async () => {
  await render(DOCUMENT.slice(0, 300), getMarkdownStreamingOptions(true))
  expect(hosts[blocks].querySelector(FADE)).not.toBeNull()
})

it('parses a finished block once, however long the stream goes on', async () => {
  const parse = vi.spyOn(Parser.prototype, 'parse')
  const parsed = () => {
    const sources = parse.mock.calls.map(([source]) => source)
    parse.mockClear()
    return sources
  }
  const stream = (content: string) =>
    act(async () =>
      roots[blocks].render(
        <BlockXMarkdown
          paragraphTag="div"
          config={markdownConfig}
          components={markdownStreamingComponents}
          streaming={STREAMING}
          content={content}
        />,
      ),
    )
  const first = prose('First') + '\n\n'
  const second = prose('Second') + '\n\n'
  await stream(first + second + 'Third par')
  expect(parsed()).toEqual([first, second, 'Third par'])

  // Only the block that is still growing is parsed again.
  await stream(first + second + 'Third paragraph')
  await stream(first + second + 'Third paragraph grows')
  expect(parsed()).toEqual(['Third paragraph', 'Third paragraph grows'])

  // A paragraph is in the block it began in for as long as it grows, so
  // what has faded in is not mounted, and faded in, again.
  const paragraph = hosts[blocks].querySelector('.x-markdown')!.lastElementChild
  expect(paragraph?.textContent).toBe('Third paragraph grows')
  const third = 'Third paragraph grows and ends.\n\n'
  await stream(first + second + third + 'Fourth')
  // It is parsed once more, now complete, and the next one starts.
  expect(parsed()).toEqual([third, 'Fourth'])
  expect(paragraph?.isConnected).toBe(true)
  expect(paragraph?.textContent).toBe('Third paragraph grows and ends.')
})

// Without the caret and the fade-in every block is made differently, so the
// end of a stream parses and renders the whole answer once more. Done at
// once, that was one task of 40 to 80 ms as the last chunk of a long answer
// landed.
it('takes the caret away at once when the stream ends and redoes the finished blocks in a render that can wait', async () => {
  const parse = vi.spyOn(Parser.prototype, 'parse')
  const parsed = () => {
    const sources = parse.mock.calls.map(([source]) => source)
    parse.mockClear()
    return sources
  }
  const element = (streaming: boolean) => (
    <BlockXMarkdown
      paragraphTag="div"
      config={markdownConfig}
      components={markdownStreamingComponents}
      streaming={getMarkdownStreamingOptions(streaming)}
      content={content}
    />
  )
  const [first, second, third] = ['First', 'Second', 'Third'].map(
    (topic) => prose(topic) + '\n\n',
  )
  const content = first + second + third
  const host = hosts[blocks]
  await act(async () => roots[blocks].render(element(true)))
  expect(parsed()).toEqual([first, second, third])
  expect(host.querySelector(CARET)).not.toBeNull()
  const fading = host.querySelectorAll(FADE).length
  expect(fading).toBeGreaterThan(2)

  let atOnce: string[] = []
  await act(async () => {
    flushSync(() => roots[blocks].render(element(false)))
    // On screen with the last chunk: no caret, and only the block that
    // carried it was made again.
    atOnce = parsed()
    expect(host.querySelector(CARET)).toBeNull()
    expect(host.querySelectorAll(FADE)).toHaveLength(fading)
  })
  expect(atOnce).toEqual([third])
  // What follows: the answer as it is rendered when it never streamed.
  expect(parsed()).toEqual([first, second, third])
  expect(host.querySelector(FADE)).toBeNull()
  await act(async () =>
    roots[library].render(
      <XMarkdown
        paragraphTag="div"
        config={markdownConfig}
        components={markdownStreamingComponents}
        streaming={getMarkdownStreamingOptions(false)}
      >
        {content}
      </XMarkdown>,
    ),
  )
  expect(markup(host)).toBe(markup(hosts[library]))
})

it('keeps CJK-adjacent punctuation inside emphasis as a shot note streams', async () => {
  const phrase = '**最后是否停住：**未设置停留，持续微推至第 71 帧。'
  for (const chunk of [
    '**最后',
    '**最后是否停住：**',
    phrase,
    phrase + '\n\n下一镜',
  ]) {
    await render(chunk, STREAMING)
    expect(markup(hosts[blocks])).toBe(markup(hosts[library]))
    if (chunk.includes('未设置'))
      expect(hosts[blocks].querySelector('strong')?.textContent).toBe(
        '最后是否停住：',
      )
  }
  await render(phrase, STATIC)
  expect(hosts[blocks].querySelector('strong')?.textContent).toBe(
    '最后是否停住：',
  )
  expect(hosts[blocks].textContent?.trimEnd()).toBe(phrase.replaceAll('**', ''))
})

it('preserves code and links while formatting multilingual cues and leaves ordinary Markdown alone', () => {
  const parser = new Parser({ markedConfig: markdownConfig })
  const baseline = new Parser()
  const md = [
    '镜头**「星仪」**缓推',
    '次の**「正面」**です',
    '다음은**“정면”**입니다',
    '参见**[分镜](https://example.test/a_b)**预演',
    '`**原文：**保持`',
  ].join('\n\n')
  const html = parser.parse(md)
  for (const cue of ['「星仪」', '「正面」', '“정면”'])
    expect(html).toContain('<strong>' + cue + '</strong>')
  expect(html).toContain('<strong><a href="https://example.test/a_b"')
  expect(html).toContain('**原文：**保持')
  for (const sample of [
    '**cut.**end',
    '3*4*5',
    'an_id_for_a_shot',
    '__a__ & **b**',
    '~~test~~',
    'https://example.test/a_1',
  ]) {
    expect(parser.parse(sample)).toBe(baseline.parse(sample))
  }
})
