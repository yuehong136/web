import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { ChatWorkspace } from '@/components/chat/chat-workspace'
import { useChatWorkspace } from '@/components/chat/chat-workspace-context'
import { setProductLanguage } from '@/locales/i18n'
import {
  SearchExecutionMode,
  SearchExecutionPhase,
  SearchSourceMode,
  type ChunkResult,
  type SearchTurn,
} from '@/types/search'
import { toReferenceChunk } from '../../search-reference-chunk'
import SearchTurnItem, { type SearchTurnItemProps } from '../search-turn-item'

// The round, its answer and the panel beside it are the real ones; only the
// layout that places them is not.
vi.mock('@/components/layout/ai-workspace', () => ({
  AiWorkspace: ({
    children,
    detail,
  }: {
    children: ReactNode
    detail: ReactNode
  }) => (
    <>
      <main data-workspace-main>{children}</main>
      <aside data-workspace-detail>{detail}</aside>
    </>
  ),
}))

const hit = (id: string): ChunkResult => ({
  chunk_id: id,
  text: `Passage ${id}`,
  doc_id: `doc-${id}`,
  docnm_kwd: `${id}.pdf`,
  kb_id: 'kb',
  similarity: 0.5,
  vector_similarity: 0.5,
  term_similarity: 0.5,
})
const document = (id: string) => ({
  doc_id: `doc-${id}`,
  doc_name: `${id}.pdf`,
  count: 20,
})
const retrieved: SearchTurn = {
  id: 'turn',
  query: 'Question',
  executionMode: SearchExecutionMode.DEEP_RESEARCH,
  sourceMode: SearchSourceMode.KNOWLEDGE_BASE,
  summaryEnabled: true,
  relatedEnabled: false,
  mindmapEnabled: false,
  rerankEnabled: false,
  rerankModelId: '',
  rerankModelName: '',
  kbIdsSnapshot: [],
  summary: '',
  summaryReferences: [],
  isStreaming: true,
  // The search shows its best three of sixty matches.
  chunks: ['x', 'b', 'a'].map(hit),
  docAggs: ['x', 'b', 'a'].map(document),
  relatedQuestions: [],
  total: 60,
  phase: SearchExecutionPhase.SUMMARIZING,
}
// The answer had five passages and cites the third, which the search left out,
// and then the second.
const answered: SearchTurn = {
  ...retrieved,
  summary: 'First [ID:2], then [ID:1].',
  summaryReferences: ['a', 'b', 'c', 'd', 'e'].map((id) =>
    toReferenceChunk(hit(id)),
  ),
  isStreaming: false,
  phase: SearchExecutionPhase.COMPLETE,
}

let root: Root
let host: HTMLDivElement
function Round(props: Partial<SearchTurnItemProps>) {
  const workspace = useChatWorkspace()!
  return (
    <SearchTurnItem
      index={0}
      isLatest
      expanded
      turn={answered}
      selectedDocIds={null}
      onToggleExpand={vi.fn()}
      onDocFilterChange={vi.fn()}
      onPrefill={vi.fn()}
      onResultSizeChange={vi.fn()}
      onViewReference={(chunk, references, options) =>
        workspace.viewReference(chunk, references, options?.messageId, options)
      }
      {...props}
    />
  )
}
const render = (props: Partial<SearchTurnItemProps> = {}) =>
  act(async () =>
    root.render(
      <ChatWorkspace scopeKey="search">
        <Round {...props} />
      </ChatWorkspace>,
    ),
  )
beforeEach(async () => {
  stubChatDOM()
  await setProductLanguage('en-US')
  host = window.document.createElement('div')
  window.document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

const round = () => host.querySelector('main')!
const dock = () => host.querySelector('aside')!
const tab = (scope: Element, name: string) =>
  [...scope.querySelectorAll<HTMLElement>('[role="tab"]')].find((item) =>
    item.textContent!.startsWith(name),
  )!
const openPassages = () =>
  act(async () => {
    tab(round(), 'Passages').click()
    // The control for the number of passages loads with the tab.
    await vi.dynamicImportSettled()
  })
const cards = () =>
  [...round().querySelectorAll('article')].map((card) => ({
    name: card.querySelector('[title$=".pdf"]')!.textContent,
    number: card.querySelector('.sr-only')?.textContent,
    notCited: card.textContent!.includes('Not cited'),
    open: card.getAttribute('aria-current') === 'true',
  }))
const inspect = (name: string) =>
  act(async () =>
    [...round().querySelectorAll('article')]
      .find((card) => card.textContent!.includes(name))!
      .querySelector<HTMLButtonElement>('button:last-of-type')!
      .click(),
  )

it('lists what the answer cites first, with the numbers in the text, also when the search left it out', async () => {
  await render()
  await openPassages()
  const uncited = { number: undefined, notCited: true, open: false }
  expect(cards()).toEqual([
    { name: 'b.pdf', number: 'Citation 2', notCited: false, open: false },
    { name: 'c.pdf', number: 'Citation 3', notCited: false, open: false },
    { name: 'x.pdf', ...uncited },
    { name: 'a.pdf', ...uncited },
    { name: 'd.pdf', ...uncited },
    { name: 'e.pdf', ...uncited },
  ])
  // The same six everywhere, and the sixty only as what the search matched.
  expect(tab(round(), 'Passages').textContent).toBe('Passages6')
  expect(
    round().textContent!.match(/Retrieved 6 chunks, cited 2/g),
  ).toHaveLength(2)
  expect(round().textContent).toContain('of 60 matches')
  expect(round().textContent).not.toMatch(/\b(?:3|5) chunks/)
})

it('opens a passage the answer does not cite as just that', async () => {
  await render()
  await openPassages()
  await inspect('x.pdf')
  expect(cards().filter(({ open }) => open)).toMatchObject([{ name: 'x.pdf' }])
  const source = dock().querySelector('[data-evidence-source]')!
  expect(source.querySelector('header')!.textContent).toBe('PDFx.pdfNot cited')
  expect(tab(dock(), 'Sources').textContent).toBe('Sources2')
  expect(tab(dock(), 'All chunks').textContent).toBe('All chunks6')

  await inspect('c.pdf')
  expect(
    dock().querySelector('[data-evidence-source] header')!.textContent,
  ).toContain('Citation 3')
})

it('keeps the panel on the passage being read, and true, when the answer arrives', async () => {
  await render({ turn: retrieved })
  await openPassages()
  // Nothing is said about citations while the answer is being written.
  expect(cards().map(({ number, notCited }) => [number, notCited])).toEqual([
    [undefined, false],
    [undefined, false],
    [undefined, false],
  ])
  await inspect('b.pdf')
  expect(tab(dock(), 'All chunks').textContent).toBe('All chunks3')
  expect(tab(dock(), 'Sources').textContent).toBe('Sources')
  expect(dock().textContent).not.toMatch(/Not cited|Citation/)
  await render({ turn: answered })
  const source = dock().querySelector('[data-evidence-source]')!
  expect(source.getAttribute('data-evidence-source')).toBe('b')
  expect(source.querySelector('header')!.textContent).toContain('Citation 2')
  expect(tab(dock(), 'All chunks').textContent).toBe('All chunks6')
  expect(cards().filter(({ open }) => open)).toMatchObject([{ name: 'b.pdf' }])
})

it('says nothing about citations in a round without an answer', async () => {
  await render({
    turn: {
      ...retrieved,
      summaryEnabled: false,
      isStreaming: false,
      phase: SearchExecutionPhase.COMPLETE,
    },
  })
  expect(cards()).toHaveLength(3)
  await inspect('a.pdf')
  expect(host.textContent).toContain('Retrieved 3 chunks')
  expect(host.textContent).not.toMatch(/Not cited|Citation|cited \d/)
})

it('narrows the list to documents without changing any number', async () => {
  await render({ selectedDocIds: ['doc-c', 'doc-x'] })
  await openPassages()
  expect(cards().map(({ name, number }) => [name, number])).toEqual([
    ['c.pdf', 'Citation 3'],
    ['x.pdf', undefined],
  ])
  expect(tab(round(), 'Passages').textContent).toBe('Passages2/6')
  // Every document of the round can be chosen, not only those the search found.
  expect(round().querySelectorAll('[role="checkbox"]')).toHaveLength(6)
})

it('still lists what the answer cites when the search fails', async () => {
  const onRetryResults = vi.fn()
  await render({
    turn: { ...answered, chunks: [], docAggs: [], total: 0 },
    refinementError: true,
    onRetryResults,
  })
  await openPassages()
  expect(round().textContent).toContain('Search could not finish.')
  expect(
    cards()
      .map(({ name }) => name)
      .slice(0, 2),
  ).toEqual(['b.pdf', 'c.pdf'])
  expect(round().textContent).not.toContain('of 0 matches')
})
