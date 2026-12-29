import { act, type ComponentType, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  compilationAPI,
  type Article,
  type ArtifactItem,
} from '@/api/knowledge-compilation'
import { knowledgeAPI } from '@/api/knowledge'
import { knowledgeIndexAPI, type IndexTrace } from '@/api/knowledge-index'
import * as download from '@/lib/download'
import { changeLanguage } from '@/locales/i18n'
import { KnowledgeCompilationPage } from '..'

vi.mock('@/hooks/use-knowledge-request', () => ({
  useFetchKnowledgeDetail: () => ({ knowledgeBase: { name: 'Handbook' } }),
}))
vi.mock('../method-author', () => ({
  LinkedMethod: () => null,
  CreateMethod: () => null,
}))
vi.mock('../setup', () => ({ Setup: () => <p>Document rules</p> }))
// The renderer has its own tests; here only headings and links matter.
vi.mock('@/components/chat/streaming-x-markdown', () => ({
  StreamingXMarkdown: ({
    content,
    components,
  }: {
    content: string
    components: Record<
      string,
      ComponentType<{ href: string; children: ReactNode }>
    >
  }) => (
    <div className="x-markdown">
      {content.split('\n').map((line, index) => {
        const heading = line.match(/^## (.+)/)?.[1]
        const link = line.match(/^\[(.+)\]\((.+)\)/)
        const Anchor = components.a
        return heading ? (
          <h2 key={index}>{heading}</h2>
        ) : link ? (
          <Anchor key={index} href={link[2]}>
            {link[1]}
          </Anchor>
        ) : (
          <p key={index}>{line}</p>
        )
      })}
    </div>
  ),
}))
vi.mock('@/components/chat/evidence-source-reader', () => ({
  OriginalDocument: ({
    source,
    chunk,
  }: {
    source: { documentName: string }
    chunk?: { id: string }
  }) => (
    <p data-original={source.documentName} data-passage={chunk?.id}>
      Original
    </p>
  ),
}))

const items: ArtifactItem[] = ['Chunking', 'Recall', 'Rerank'].map((title) => ({
  page_type: 'concept',
  slug: title.toLowerCase(),
  title,
  topic: 'Search',
  summary: `About ${title}`,
}))
const text = (title: string) =>
  `# ${title}\nIntro to ${title}\n## Why\n[See Rerank](artifact/kb/concept/rerank)\n[Outside](https://example.com)\n## How\nSteps`

let host: HTMLDivElement
let root: Root
let client: QueryClient
let trace: Partial<IndexTrace>
let router: ReturnType<typeof createMemoryRouter>
const run = vi.fn()

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  Element.prototype.scrollIntoView = vi.fn()
  await changeLanguage('en-US')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  trace = {
    id: 'task',
    progress: 1,
    progress_msg: '',
    create_time: 1000,
    update_time: 2000,
  }
  run.mockReset().mockResolvedValue({ task_id: 'next' })
  vi.spyOn(knowledgeIndexAPI, 'run').mockImplementation(run)
  vi.spyOn(knowledgeIndexAPI, 'trace').mockImplementation(
    async () => trace as IndexTrace,
  )
  vi.spyOn(compilationAPI, 'groups').mockResolvedValue({ groups: [], total: 0 })
  vi.spyOn(compilationAPI, 'sourceChanges').mockResolvedValue({
    newly_uploaded: 0,
    removed: 0,
    newly_uploaded_doc_ids: [],
    removed_doc_ids: [],
    eligible_doc_ids: ['page-source'],
    involved_doc_ids: ['page-source'],
  })
  vi.spyOn(compilationAPI, 'allArticles').mockResolvedValue(items)
  vi.spyOn(compilationAPI, 'article').mockImplementation(async (_id, page) => {
    const found = items.find(
      ({ slug, page_type }) =>
        slug === page.slug && page_type === page.page_type,
    )
    return found
      ? ({
          ...found,
          id: 'row',
          can_edit: true,
          content_md_rendered: text(found.title),
          source_doc_ids: ['doc-a', 'kb', 'doc-gone', 'doc-a'],
          source_chunk_ids: ['c1', 'c2'],
        } satisfies Article)
      : null
  })
  vi.spyOn(knowledgeAPI.document, 'list').mockResolvedValue({
    docs: [],
    total: 0,
  } as never)
  vi.spyOn(knowledgeAPI.document, 'listByIds').mockResolvedValue([
    { id: 'doc-a', name: 'Guide.pdf' },
  ] as never)
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  host.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function settle(check: () => void) {
  await vi.waitFor(async () => {
    await act(async () => {})
    check()
  })
}
async function open(search = '') {
  router = createMemoryRouter(
    [
      {
        path: '/knowledge/:id/compilation',
        element: <KnowledgeCompilationPage />,
      },
    ],
    { initialEntries: [`/knowledge/kb/compilation${search}`] },
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
}
const title = () => host.querySelector('article h2')?.textContent
const current = () =>
  host.querySelector('.wiki [aria-current="page"]')?.textContent
const byText = (selector: string, name: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
    (element) =>
      (element.getAttribute('aria-label') ?? element.textContent)?.trim() ===
      name,
  )!
const click = (element: HTMLElement) =>
  act(async () => {
    element.focus()
    element.click()
  })
async function type(
  input: HTMLInputElement | HTMLTextAreaElement,
  value: string,
) {
  await act(async () => {
    const prototype = Object.getPrototypeOf(input) as object
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

it('reads a concept and an entity under the same topic without changing their kinds', async () => {
  const entity = { ...items[1], page_type: 'entity', slug: 'recall' }
  vi.mocked(compilationAPI.allArticles).mockResolvedValue([items[0], entity])
  vi.mocked(compilationAPI.article).mockImplementation(async (_id, page) => ({
    ...page,
    id: 'row',
    content_md_rendered: text(page.title),
    source_doc_ids: [],
    source_chunk_ids: [],
  }))
  await open('?page=concept%2Fchunking')
  await settle(() => expect(title()).toBe('Chunking'))
  await click(byText('nav a', 'Recall'))
  await settle(() => expect(title()).toBe('Recall'))
  expect(new URLSearchParams(router.state.location.search).get('page')).toBe(
    'entity/recall',
  )
  expect(compilationAPI.article).toHaveBeenLastCalledWith(
    'kb',
    expect.objectContaining({ page_type: 'entity', slug: 'recall' }),
  )
})

it('opens the first page, then the one in the address, and keeps other parameters', async () => {
  await open('?method=abc')
  await settle(() => expect(title()).toBe('Chunking'))
  expect(current()).toBe('Chunking')
  expect(run).not.toHaveBeenCalled()

  await click(byText('nav a', 'Rerank'))
  await settle(() => expect(title()).toBe('Rerank'))
  expect(current()).toBe('Rerank')
  const params = () => new URLSearchParams(router.state.location.search)
  expect(params().get('page')).toBe('concept/rerank')
  expect(params().get('method')).toBe('abc')

  await act(async () => router.navigate(-1))
  await settle(() => expect(title()).toBe('Chunking'))
  // Also the page that opened by itself, so that this address leads to it.
  expect(params().get('page')).toBe('concept/chunking')
})

it('moves to the neighbouring pages and goes on at their title', async () => {
  await open('?page=concept/recall')
  await settle(() => expect(title()).toBe('Recall'))
  const neighbours = host.querySelectorAll<HTMLElement>('.wiki-neighbours a')
  expect(Array.from(neighbours, (link) => link.getAttribute('rel'))).toEqual([
    'prev',
    'next',
  ])
  await click(neighbours[1])
  await settle(() => expect(title()).toBe('Rerank'))
  expect(document.activeElement).toBe(host.querySelector('article h2'))
  // The last page has nowhere further to go.
  expect(host.querySelectorAll('.wiki-neighbours a')).toHaveLength(1)
})

it('says so when a page is gone, and offers the way on', async () => {
  await open('?page=concept/removed')
  await settle(() =>
    expect(host.textContent).toContain('This topic is not here anymore'),
  )
  await click(byText('a', 'Read the first topic'))
  await settle(() => expect(title()).toBe('Chunking'))
})

it('links only to pages of the wiki; other addresses stay text', async () => {
  await open('?page=concept/recall')
  await settle(() => expect(host.textContent).toContain('Outside'))
  expect(byText('article a', 'See Rerank').getAttribute('href')).toBe(
    '/knowledge/kb/compilation?page=concept%2Frerank',
  )
  expect(byText('article a', 'Outside')).toBeUndefined()
})

it('restores the section in the address and offers an outline', async () => {
  await open('?page=concept/recall#How')
  await settle(() =>
    expect(
      vi
        .mocked(Element.prototype.scrollIntoView)
        .mock.contexts.map((element) => (element as Element).textContent),
    ).toContain('How'),
  )
  const outline = host.querySelector('nav[aria-label="On this page"]')!
  expect(
    Array.from(outline.querySelectorAll('button'), (b) => b.textContent),
  ).toEqual(['Why', 'How'])
  await click(byText('nav button', 'Why'))
  expect(document.activeElement?.textContent).toBe('Why')
})

it('narrows titles while typing and searches the text only when asked', async () => {
  const search = vi.spyOn(compilationAPI, 'search').mockResolvedValue({
    items: [
      {
        id: 'hit',
        compile_kwd: 'wiki_page',
        title: 'Chunking',
        content: 'Smaller passages',
        score: 0.8,
        doc_id: 'kb',
        source_chunk_ids: [],
        slug_kwd: 'concept/chunking',
        page_type_kwd: 'concept',
      },
    ],
  })
  await open('?page=concept/recall')
  await settle(() => expect(title()).toBe('Recall'))
  await type(
    host.querySelector<HTMLInputElement>('input[type=search]')!,
    'rank',
  )
  expect(byText('nav a', 'Rerank')).toBeDefined()
  expect(byText('nav a', 'Recall')).toBeUndefined()
  expect(search).not.toHaveBeenCalled()
  await click(byText('nav button', 'Search by meaning for “rank”'))
  // The row that asked is gone: a keyboard goes on at what was found.
  expect(document.activeElement).toBe(byText('section', 'Related content'))
  await settle(() => expect(host.textContent).toContain('Smaller passages'))
  expect(search).toHaveBeenCalledExactlyOnceWith(
    'kb',
    'rank',
    10,
    expect.any(AbortSignal),
  )
  await click(host.querySelector<HTMLElement>('.wiki-hit')!)
  await settle(() => expect(title()).toBe('Chunking'))
})

it('numbers each source once and opens it at the passages the text rests on', async () => {
  const chunks = vi
    .spyOn(knowledgeAPI.document, 'listChunks')
    .mockResolvedValue({
      total: 2,
      chunks: [
        { chunk_id: 'c2', content_with_weight: 'Second', positions: [] },
        { chunk_id: 'foreign', content_with_weight: 'x', positions: [] },
      ],
    } as never)
  await open('?page=concept/recall')
  await settle(() =>
    expect(
      byText('button', 'Source 1: Guide.pdf, view original'),
    ).toBeDefined(),
  )
  const list = host.querySelector('section[aria-label="Source documents"]')!
  expect(list.querySelectorAll('li')).toHaveLength(2)
  expect(list.textContent).toContain('This document was deleted')
  expect(chunks).not.toHaveBeenCalled()
  await click(list.querySelector('button')!)
  await settle(() =>
    expect(
      document.querySelector<HTMLElement>('[data-original]')?.dataset,
    ).toMatchObject({ original: 'Guide.pdf', passage: 'c2' }),
  )
  expect(chunks).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      kb_id: 'kb',
      doc_id: 'doc-a',
      chunk_ids: ['c1', 'c2'],
    }),
  )
})

it('saves an edit without asking for a reason and holds the way out until then', async () => {
  const update = vi
    .spyOn(compilationAPI, 'update')
    .mockImplementation(async (_id, page, content) => ({
      ...page,
      id: 'row',
      content_md_rendered: content,
    }))
  await open('?page=concept/recall')
  await settle(() => expect(byText('button', 'Edit')).toBeDefined())
  await click(byText('button', 'Edit'))
  const source = byText('textarea', 'Page content') as HTMLTextAreaElement
  expect(source.value).toBe(text('Recall'))
  expect((byText('button', 'Save') as HTMLButtonElement).disabled).toBe(true)
  await type(source, '# Recall\nRewritten')

  await click(byText('nav a', 'Rerank'))
  await settle(() =>
    expect(document.body.textContent).toContain('Discard your changes?'),
  )
  await click(byText('button', 'Keep editing'))
  expect(router.state.location.search).toBe('?page=concept/recall')
  expect(source.value).toBe('# Recall\nRewritten')

  await click(byText('button', 'Save'))
  await settle(() => expect(title()).toBe('Recall'))
  expect(update).toHaveBeenCalledExactlyOnceWith(
    'kb',
    expect.objectContaining({ slug: 'recall' }),
    '# Recall\nRewritten',
    '',
  )
  expect(host.querySelector('article')?.textContent).toContain('Rewritten')
})

it('keeps a draft whose page is removed or moved in the list meanwhile', async () => {
  await open()
  await settle(() => expect(byText('button', 'Edit')).toBeDefined())
  await click(byText('button', 'Edit'))
  const source = byText('textarea', 'Page content') as HTMLTextAreaElement
  await type(source, 'Rewritten')

  vi.mocked(compilationAPI.allArticles).mockResolvedValue(items.slice(1))
  vi.mocked(compilationAPI.article).mockResolvedValue(null)
  await act(async () => client.invalidateQueries())
  await settle(() => expect(byText('nav a', 'Chunking')).toBeUndefined())
  expect(source.isConnected).toBe(true)
  expect(source.value).toBe('Rewritten')

  await click(byText('button', 'Cancel'))
  await click(byText('button', 'Discard changes'))
  await settle(() =>
    expect(host.textContent).toContain('This topic is not here anymore'),
  )
})

it('shows the pages a build wrote once it ends, and not that they are gone', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.mocked(compilationAPI.allArticles).mockResolvedValue([])
  trace = { ...trace, progress: 0.4 }
  await open()
  await settle(() =>
    expect(host.textContent).toContain('Generating from your documents'),
  )
  trace = { ...trace, progress: 1 }
  let written = (_items: ArtifactItem[]) => {}
  vi.mocked(compilationAPI.allArticles).mockReturnValue(
    new Promise((resolve) => {
      written = resolve
    }),
  )
  await act(async () => vi.advanceTimersByTimeAsync(5000))
  await settle(() => expect(host.textContent).toContain('100%'))
  expect(host.textContent).not.toContain('previous results were removed')
  await act(async () => written(items))
  await settle(() => expect(title()).toBe('Chunking'))
  await settle(() => expect(host.querySelector('.wiki-notice')).toBeNull())
})

it('generates only on a click, and confirms before replacing what is there', async () => {
  vi.mocked(compilationAPI.allArticles).mockResolvedValue([])
  trace = {}
  await open()
  await settle(() => expect(byText('button', 'Generate wiki')).toBeDefined())
  expect(run).not.toHaveBeenCalled()
  await click(byText('button', 'Generate wiki'))
  expect(run).toHaveBeenCalledExactlyOnceWith('kb', 'wiki')
})

it('explains a failed update in one line above the text it did not replace', async () => {
  trace = { ...trace, progress: -1, progress_msg: 'Traceback: secret detail' }
  await open()
  await settle(() =>
    expect(host.querySelector('.wiki-notice')?.textContent).toContain(
      'The last update did not succeed.',
    ),
  )
  expect(host.textContent).not.toContain('secret detail')
  await settle(() => expect(title()).toBe('Chunking'))
  await click(byText('.wiki-notice button', 'Retry'))
  expect(document.body.textContent).toContain('Regenerate every topic?')
  expect(run).not.toHaveBeenCalled()
  await click(byText('button', 'Regenerate'))
  expect(run).toHaveBeenCalledOnce()
})

it('keeps a template being written while the reader looks something up', async () => {
  await open('?view=setup')
  await settle(() => expect(host.textContent).toContain('Document rules'))
  const rules = byText('p', 'Document rules')
  await click(byText('[role=radio]', 'Wiki'))
  await settle(() => expect(title()).toBe('Chunking'))
  expect(rules.isConnected).toBe(true)
  expect(rules.closest('[hidden]')).not.toBeNull()
})

/** No wiki, and these documents to look for other results in. */
function withoutWiki(docs: object[], total = docs.length) {
  trace = {}
  vi.mocked(compilationAPI.allArticles).mockResolvedValue([])
  vi.mocked(compilationAPI.groups).mockResolvedValue({
    groups: [
      { id: 'wiki', name: 'Wiki', scope: 'dataset', templates: [] },
      { id: 'graph', name: 'Graph', scope: 'file', templates: [] },
    ],
    total: 2,
  })
  vi.mocked(knowledgeAPI.document.list).mockResolvedValue({
    docs: docs.map((doc) => ({ run: '3', status: '1', ...doc })),
    total,
  } as never)
}
const bound = (group: string) => ({
  parser_config: { compilation_template_group_id: [group] },
})
const searchField = () =>
  host.querySelector<HTMLInputElement>('input[type=search]')

it('searches the structures and summaries of documents when there is no wiki', async () => {
  withoutWiki([bound('graph')])
  const found = (compile_kwd: string, title: string, content: string) => ({
    id: compile_kwd,
    compile_kwd,
    title,
    content,
    score: 0.8,
    doc_id: 'doc-a',
    source_chunk_ids: [],
    slug_kwd: '',
    page_type_kwd: '',
  })
  const search = vi.spyOn(compilationAPI, 'search').mockResolvedValue({
    items: [
      found(
        'knowledge_graph',
        'Knowledge graph',
        '{"type":"concept","name":"Recall","description":"Finds more"}',
      ),
      found('essence', 'Talks', '## Talks\n\nAbout **recall**.'),
      found('dataset_nav', 'dataset_nav', 'How to release.'),
    ],
  })
  await open()
  await settle(() => expect(searchField()).not.toBeNull())
  // The way to a wiki stays next to it until something is asked.
  expect(byText('button', 'Generate wiki')).toBeDefined()
  expect(searchField()!.getAttribute('aria-label')).toBe(
    'Search document structures and summaries',
  )
  await type(searchField()!, 'recall')
  expect(search).not.toHaveBeenCalled()
  await act(async () => searchField()!.form!.requestSubmit())
  await settle(() => expect(host.textContent).toContain('Finds more'))
  expect(search).toHaveBeenCalledExactlyOnceWith(
    'kb',
    'recall',
    10,
    expect.any(AbortSignal),
  )
  expect(byText('button', 'Generate wiki')).toBeUndefined()
  // It has no page of its own: it opens in place and leads to its document.
  const hit = host.querySelector<HTMLElement>('.wiki-hit')!
  expect(hit.textContent).toBe('RecallFinds more')
  expect(hit.getAttribute('aria-expanded')).toBe('false')
  expect(byText('a', 'View source document').getAttribute('href')).toBe(
    '/knowledge/kb/documents/doc-a/chunks',
  )
  // A summary is Markdown: words in the row, set as a text once it is opened.
  const [, talks, summary] = host.querySelectorAll<HTMLElement>('.wiki-hit')
  expect(talks.textContent).toBe('TalksAbout recall.')
  expect(summary.textContent).toBe('Document summaryHow to release.')
  await click(talks)
  await settle(() =>
    expect(talks.nextElementSibling?.querySelector('h2')).not.toBeNull(),
  )
  expect(talks.textContent).toBe('Talks')
})

it.each([
  ['no documents', [], 0, false],
  ['documents without a rule', [{}], 1, false],
  ['only a rule for the wiki', [bound('wiki')], 1, false],
  ['a document not parsed yet', [{ ...bound('graph'), run: '0' }], 1, false],
  ['a disabled document', [{ ...bound('graph'), status: '0' }], 1, false],
  ['a document from a pipeline', [{ pipeline_id: 'flow' }], 1, true],
  ['more documents than were read', [{}], 101, true],
])(
  'offers no search over nothing, as far as that is known: %s',
  async (_case, docs, total, offered) => {
    withoutWiki(docs, total)
    await open()
    await settle(() => expect(byText('button', 'Generate wiki')).toBeDefined())
    expect(!!searchField()).toBe(offered)
  },
)

it('counts every source and reads the names of a long list in parts', async () => {
  const ids = Array.from({ length: 230 }, (_, index) => `doc-${index}`)
  vi.mocked(compilationAPI.article).mockResolvedValue({
    ...items[1],
    content_md_rendered: 'Text',
    source_doc_ids: ids,
  })
  const names = vi
    .mocked(knowledgeAPI.document.listByIds)
    .mockImplementation(
      async (_kb, asked) =>
        asked.map((id) => ({ id, name: `${id}.pdf` })) as never,
    )
  await open('?page=concept/recall')
  await settle(() =>
    expect(host.querySelector('.wiki-source-chip')).not.toBeNull(),
  )
  expect(host.textContent).toContain('Written from 230 documents')
  const rows = () => host.querySelectorAll('.wiki-sources li')
  const asked = () => names.mock.calls.map(([, group]) => group.length)
  expect(rows()).toHaveLength(8)
  expect(asked()).toEqual([100])

  await click(byText('button', 'Show more (8 of 230 shown)'))
  expect(rows()).toHaveLength(100)
  expect(asked()).toEqual([100])
  await click(byText('button', 'Show more (100 of 230 shown)'))
  await settle(() => expect(rows()[199]?.textContent).toContain('doc-199.pdf'))
  await click(byText('button', 'Show all 230'))
  await settle(() => expect(rows()[229]?.textContent).toContain('doc-229.pdf'))
  expect(asked()).toEqual([100, 100, 30])
  await click(byText('button', 'Show fewer'))
  expect(rows()).toHaveLength(8)
  // Names that were read stay when reading them again fails.
  names.mockRejectedValue(new Error('offline'))
  await act(async () => {
    await client.refetchQueries()
    await new Promise((drawn) => setTimeout(drawn))
  })
  expect(rows()).toHaveLength(8)
  expect(rows()[7].textContent).toContain('doc-7.pdf')
})

it('downloads a former version under a name of its own', async () => {
  const saved = new Date(2026, 11, 20, 14, 30, 5).getTime()
  const revision = (id: string) => ({
    id,
    kb_id: 'kb',
    file_id: 'row',
    slug: 'concept/recall',
    title: 'Edit Wiki page',
    create_time: saved,
  })
  vi.spyOn(compilationAPI, 'revisions').mockResolvedValue({
    total: 2,
    commits: [revision('new'), revision('old')],
  })
  vi.spyOn(compilationAPI, 'revision').mockImplementation(
    async (_id, _slug, commit) => ({
      ...revision(commit),
      diff: '',
      content_after: `Text of ${commit}`,
    }),
  )
  const save = vi.spyOn(download, 'downloadTextFile').mockReturnValue()
  await open('?page=concept/recall')
  await settle(() => expect(title()).toBe('Recall'))
  await click(byText('button', 'Download Markdown'))
  await click(byText('button', 'Revision history'))
  const versions = () =>
    document.querySelectorAll<HTMLElement>('ol .wiki-entry[aria-expanded]')
  await settle(() => expect(versions()).toHaveLength(2))
  // The latest one is the page itself.
  await click(versions()[0])
  await settle(() => expect(byText('[role=radio]', 'Changes')).toBeDefined())
  expect(byText('button', 'Download this version')).toBeUndefined()
  await click(versions()[1])
  await settle(() =>
    expect(byText('button', 'Download this version')).toBeDefined(),
  )
  await click(byText('button', 'Download this version'))
  expect(save.mock.calls).toEqual([
    [text('Recall'), 'Recall.md', 'text/markdown'],
    ['Text of old', 'Recall 2026-12-20 14-30-05.md', 'text/markdown'],
  ])
})

it('says under the title what a page is about, unless the text does', async () => {
  const about = () => host.querySelector('article header > p')?.textContent
  await open('?page=concept/recall')
  await settle(() => expect(title()).toBe('Recall'))
  expect(about()).toBe('About Recall')
  vi.mocked(compilationAPI.article).mockResolvedValue({
    ...items[2],
    content_md_rendered: '# Rerank\nAbout Rerank\n## Why\nOrder',
  })
  await click(byText('nav a', 'Rerank'))
  await settle(() => expect(title()).toBe('Rerank'))
  expect(about()).toBeUndefined()
})

it('keeps navigation separate from article and skills builds, including a read-only server', async () => {
  const navigation = vi.spyOn(compilationAPI, 'navigation').mockResolvedValue({
    total: 0,
    items: [
      {
        id: 'node',
        name: 'Harvest',
        doc_id: 'doc',
        type: 'doc',
        description: 'Tree crops',
        has_children: false,
        doc_count: 1,
        parent_kwd: 'root',
      },
    ],
  })
  await open('?view=navigation')
  await settle(() => expect(host.textContent).toContain('Tree crops'))
  expect(byText('button', 'Clear outline')).toBeUndefined()
  expect(byText('button', 'Remove Harvest from outline')).toBeUndefined()
  expect(byText('button', 'Delete results')).toBeUndefined()
  expect(host.querySelector('a[href*="/doc/chunks"]')).not.toBeNull()
  await click(byText('button', 'Wiki'))
  await settle(() => expect(title()).toBe('Chunking'))
  await click(byText('button', 'Outline & page index'))
  await settle(() => expect(host.textContent).toContain('Tree crops'))
  expect(router.state.location.search).toContain('view=navigation')
  expect(navigation).toHaveBeenCalledWith('kb', '', expect.any(AbortSignal))
})

it('retries the authorized wiki comparison and keeps existing content visible until the replacement is confirmed', async () => {
  vi.mocked(compilationAPI.sourceChanges)
    .mockRejectedValueOnce(new Error('hidden detail'))
    .mockResolvedValue({
      newly_uploaded: 2,
      removed: 1,
      newly_uploaded_doc_ids: ['pipeline-doc', 'late-page'],
      removed_doc_ids: ['retired'],
      eligible_doc_ids: ['pipeline-doc', 'late-page'],
      involved_doc_ids: ['retired'],
    })
  await open()
  await settle(() =>
    expect(host.textContent).toContain('Could not check the documents'),
  )
  expect(host.textContent).not.toContain('hidden detail')
  await click(byText('button', 'Retry'))
  await settle(() => expect(host.textContent).toContain('Added 2, removed 1'))
  expect(host.textContent).toContain('Intro to Chunking')
  await click(byText('button', 'Regenerate'))
  expect(run).not.toHaveBeenCalled()
  expect(
    document.querySelector('[role=dialog], [role=alertdialog], dialog'),
  ).not.toBeNull()
})

it('keeps Wiki graph queries separate from the article list and can reset an empty neighbourhood', async () => {
  const fetch = vi
    .spyOn(compilationAPI, 'graph')
    .mockResolvedValue({ entities: [], relations: [] })
  await open('?view=graph')
  await settle(() => expect(fetch).toHaveBeenCalledOnce())
  await type(
    host.querySelector<HTMLInputElement>(
      'form[aria-label="Search graph"] input[type=search]',
    )!,
    '  Atlas  ',
  )
  expect(fetch).toHaveBeenCalledOnce()
  await click(byText('button', 'Search graph'))
  await settle(() => expect(host.textContent).toContain('No connected results'))
  expect(fetch).toHaveBeenLastCalledWith(
    'kb',
    { keywords: 'Atlas', top_n: 512 },
    expect.any(AbortSignal),
  )
  await click(byText('button', 'Back to overview'))
  await settle(() =>
    expect(fetch).toHaveBeenLastCalledWith(
      'kb',
      { top_n: 512 },
      expect.any(AbortSignal),
    ),
  )
  expect(compilationAPI.allArticles).toHaveBeenCalledOnce()
  expect(compilationAPI.article).not.toHaveBeenCalled()
})

it('follows the latest update without replacing the page or starting a second task', async () => {
  trace = {
    ...trace,
    progress: 0.1,
    progress_msg: 'created task wiki\n12:50:00 Compiling wiki',
  }
  const stop = vi.spyOn(knowledgeIndexAPI, 'delete').mockResolvedValue({})
  await open()
  await settle(() => expect(title()).toBe('Chunking'))
  await click(byText('button', 'View update log'))
  await settle(() =>
    expect(document.querySelector('[role=dialog] ol')?.textContent).toContain(
      '12:50:00',
    ),
  )
  expect(title()).toBe('Chunking')
  expect(run).not.toHaveBeenCalled()
  trace = {
    ...trace,
    progress: 0.55,
    progress_msg:
      '12:52:00 wiki REFINE: 6/10 pages written (private-page)\n[ERROR] secret',
  }
  await act(async () => client.invalidateQueries())
  await settle(() =>
    expect(document.querySelector('[role=dialog] ol')?.textContent).toContain(
      '6 of 10',
    ),
  )
  expect(document.body.textContent).not.toMatch(/private-page|secret|12:50:00/)
  await click(byText('[role=dialog] button', 'Close'))
  await settle(() => expect(document.querySelector('[role=dialog]')).toBeNull())
  expect(stop).not.toHaveBeenCalled()
  await click(byText('button', 'View update log'))
  await settle(() =>
    expect(byText('[role=dialog] button', 'Stop')).toBeDefined(),
  )
  await click(byText('[role=dialog] button', 'Stop'))
  expect(stop).toHaveBeenCalledExactlyOnceWith('kb', 'wiki', {
    wipe: false,
    taskId: 'task',
  })
  expect(run).not.toHaveBeenCalled()
  trace = { ...trace, id: 'new-task', progress: 0, progress_msg: '' }
  await act(async () => client.invalidateQueries())
  await settle(() => expect(document.querySelector('[role=dialog]')).toBeNull())
  expect(title()).toBe('Chunking')
})

it('reports first-build events and replaces errors with a clean retry', async () => {
  vi.mocked(compilationAPI.allArticles).mockResolvedValue([])
  trace = {
    ...trace,
    progress: 0,
    progress_msg: 'created task wiki\n\n[ERROR] Traceback: secret detail',
  }
  await open()
  await settle(() =>
    expect(host.querySelector('.wiki-build-log')?.textContent).toContain(
      'Request submitted',
    ),
  )
  expect(host.textContent).not.toContain('secret detail')
  expect(host.querySelector('progress')?.value).toBe(0)
  expect(byText('button', 'View update log')).toBeUndefined()
  trace = { ...trace, progress: -1 }
  await act(async () => client.invalidateQueries())
  await settle(() => expect(byText('button', 'Retry')).toBeDefined())
  expect(host.querySelector('.wiki-build-log')).toBeNull()
  await click(byText('button', 'Retry'))
  expect(run).toHaveBeenCalledExactlyOnceWith('kb', 'wiki')
})
