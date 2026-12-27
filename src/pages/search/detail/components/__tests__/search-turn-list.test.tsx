import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import {
  SearchExecutionMode,
  SearchExecutionPhase,
  SearchSourceMode,
  type ChunkResult,
  type SearchTurn,
} from '@/types/search'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import type { SearchPassage } from '../../search-evidence'
import { toReferenceChunk } from '../../search-reference-chunk'
import { createSearchTranscript } from '../../hooks/search-transcript'
import { SearchTurnList, type SearchTurnListProps } from '../search-turn-list'

/** What rendered, in order: each round, and the parts inside a round. */
const drawn = vi.hoisted(() => ({
  rounds: [] as string[],
  summaries: [] as string[],
  sources: [] as string[],
  passages: [] as string[],
}))
vi.mock('../search-turn-item', async (original) => {
  const { default: Item } =
    await original<typeof import('../search-turn-item')>()
  return {
    default: (props: Parameters<typeof Item>[0]) => {
      drawn.rounds.push(props.turn.id)
      return <Item {...props} />
    },
  }
})
// The parts are memoized as the real ones are: one renders again only when
// the round hands it something new.
vi.mock('../search-summary-card', async () => {
  const { memo } = await import('react')
  return {
    default: memo(function Card({ summary }: { summary: string }) {
      drawn.summaries.push(summary)
      return <p data-summary>{summary}</p>
    }),
  }
})
vi.mock('../search-doc-filter-rail', async (original) => {
  const { memo } = await import('react')
  const { default: Rail } =
    await original<typeof import('../search-doc-filter-rail')>()
  return {
    default: memo(function Sources(props: Parameters<typeof Rail>[0]) {
      drawn.sources.push(props.docAggs[0]?.doc_id ?? '')
      return <Rail {...props} />
    }),
  }
})
vi.mock('../search-chunk-list', async () => {
  const { memo } = await import('react')
  return {
    default: memo(function Passages({
      passages,
      onViewDetail,
    }: {
      passages: SearchPassage[]
      onViewDetail: (chunk: ReferenceChunk) => void
    }) {
      if (!passages.length) return <span>No matching passages</span>
      const [{ chunk }] = passages
      drawn.passages.push(`${chunk.id}`)
      return (
        <button type="button" onClick={() => onViewDetail(chunk)}>
          Inspect {chunk.id}
        </button>
      )
    }),
  }
})

const passage = (id: string): ChunkResult => ({
  chunk_id: `chunk-${id}`,
  text: 'Passage',
  doc_id: `doc-${id}`,
  docnm_kwd: `${id}.pdf`,
  kb_id: 'kb',
  similarity: 1,
  vector_similarity: 1,
  term_similarity: 1,
})
const round = (id: string, partial: Partial<SearchTurn> = {}): SearchTurn => ({
  id,
  query: `Question ${id}`,
  executionMode: SearchExecutionMode.DEEP_RESEARCH,
  sourceMode: SearchSourceMode.KNOWLEDGE_BASE,
  summaryEnabled: true,
  relatedEnabled: true,
  mindmapEnabled: false,
  rerankEnabled: false,
  rerankModelId: '',
  rerankModelName: '',
  kbIdsSnapshot: ['kb'],
  summary: `Summary ${id}`,
  summaryReferences: [],
  thinking: '',
  isStreaming: false,
  chunks: [passage(id)],
  docAggs: [{ doc_id: `doc-${id}`, doc_name: `${id}.pdf`, count: 1 }],
  relatedQuestions: [`More about ${id}?`],
  total: 1,
  phase: SearchExecutionPhase.COMPLETE,
  ...partial,
})
const rounds = () => [
  round('one'),
  round('two', {
    summary: 'Part',
    isStreaming: true,
    phase: SearchExecutionPhase.SUMMARIZING,
  }),
]

const handlers = () => ({
  onToggleExpand: vi.fn(),
  onDocFilterChange: vi.fn(),
  onResultSizeChange: vi.fn(),
  onRetryResults: vi.fn(),
  onPrefill: vi.fn(),
  onViewReference: vi.fn(),
})
/** The records the page keeps per round: the same objects until one changes. */
const NONE = {}
const BOTH_OPEN = { one: true, two: true }
const list = (
  transcript: SearchTurnListProps['transcript'],
  props: Partial<SearchTurnListProps> = {},
) => (
  <SearchTurnList
    transcript={transcript}
    expandedByTurnId={BOTH_OPEN}
    docFilterByTurnId={NONE}
    resultSizes={NONE}
    refining={NONE}
    refinementErrors={NONE}
    sourceOptions={NONE}
    {...handlers()}
    {...props}
  />
)
const forget = () => {
  for (const log of Object.values(drawn)) log.length = 0
}
const button = (name: string) =>
  [...host.querySelectorAll('button')].find(
    (candidate) =>
      (candidate.getAttribute('aria-label') ?? candidate.textContent) === name,
  )!
/** The rounds themselves; follow-up questions are a section inside one. */
const sectionsOf = () => [...host.querySelectorAll('section[aria-busy]')]
/** With a summary a round keeps its passages closed until asked for. */
const openPassages = () =>
  act(async () => {
    for (const toggle of host.querySelectorAll<HTMLButtonElement>(
      '[role="tab"]',
    ))
      if (toggle.textContent?.startsWith('Passages')) toggle.click()
  })

let root: Root
let host: HTMLDivElement
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  forget()
  await setProductLanguage('en-US')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

it('shows the rounds in order, the latest open unless the reader chose otherwise', async () => {
  const transcript = createSearchTranscript(rounds())
  await act(async () =>
    root.render(list(transcript, { expandedByTurnId: NONE })),
  )
  const sections = sectionsOf()
  expect(sections.map((section) => section.getAttribute('aria-busy'))).toEqual([
    'false',
    'true',
  ])
  expect(sections[0].textContent).toContain('Round 1')
  expect(sections[1].textContent).toContain('Round 2')
  expect(sections[1].textContent).toContain('Current')
  expect(sections[0].textContent).not.toContain('Current')
  // Closed: a two-line preview and no summary card; open: the card.
  expect(sections[0].querySelector('[data-summary]')).toBeNull()
  expect(sections[0].textContent).toContain('Summary one')
  expect(sections[1].querySelector('[data-summary]')?.textContent).toBe('Part')

  await act(async () =>
    root.render(
      list(transcript, { expandedByTurnId: { one: true, two: false } }),
    ),
  )
  expect(sections[0].querySelector('[data-summary]')?.textContent).toBe(
    'Summary one',
  )
  expect(sections[1].querySelector('[data-summary]')).toBeNull()
})

it('renders only the round being written, and in it only the summary, when a chunk arrives', async () => {
  const transcript = createSearchTranscript(rounds())
  await act(async () => root.render(list(transcript)))
  expect(drawn.rounds).toEqual(['one', 'two'])
  expect(drawn.summaries).toEqual(['Summary one', 'Part'])
  expect(drawn.sources).toEqual([])
  await openPassages()
  expect(drawn.sources).toEqual(['doc-one', 'doc-two'])
  expect(drawn.passages).toEqual(['chunk-one', 'chunk-two'])
  forget()
  const sections = sectionsOf()

  await act(async () =>
    transcript.setMessages((turns) =>
      turns.map((turn) =>
        turn.id === 'two' ? { ...turn, summary: 'Part two' } : turn,
      ),
    ),
  )
  expect(drawn.rounds).toEqual(['two'])
  expect(drawn.summaries).toEqual(['Part two'])
  // Its sources and passages got the same props: they are skipped.
  expect(drawn.sources).toEqual([])
  expect(drawn.passages).toEqual([])
  // The rounds are the same elements, not new ones.
  expect(sectionsOf()).toEqual(sections)
  expect(host.querySelectorAll('[data-summary]')[1].textContent).toBe(
    'Part two',
  )
})

it('renders the round a refinement belongs to and not the others', async () => {
  const transcript = createSearchTranscript(
    rounds().map((turn) => ({ ...turn, isStreaming: false })),
  )
  await act(async () => root.render(list(transcript)))
  await openPassages()
  forget()
  await act(async () =>
    root.render(list(transcript, { refining: { one: true } })),
  )
  expect(drawn.rounds).toEqual(['one'])
  expect(
    sectionsOf().map((section) => section.getAttribute('aria-busy')),
  ).toEqual(['true', 'false'])
  forget()
  // The refined passages arrive in the store: again only that round.
  await act(async () =>
    transcript.setMessages((turns) =>
      turns.map((turn) =>
        turn.id === 'one'
          ? { ...turn, chunks: [passage('refined')], total: 1 }
          : turn,
      ),
    ),
  )
  expect(drawn.rounds).toEqual(['one'])
  expect(drawn.passages).toEqual(['chunk-refined'])
  expect(drawn.summaries).toEqual([])
})

it('renders no round when the page hands over new handlers, and calls the latest with the round’s id', async () => {
  const transcript = createSearchTranscript(
    rounds().map((turn) => ({ ...turn, isStreaming: false })),
  )
  const first = handlers()
  const latest = handlers()
  const options = { refinementErrors: { two: true } }
  await act(async () => root.render(list(transcript, { ...options, ...first })))
  await openPassages()
  forget()
  // What any render of the page does: every handler is a new function.
  await act(async () =>
    root.render(list(transcript, { ...options, ...latest })),
  )
  expect(drawn).toEqual({
    rounds: [],
    summaries: [],
    sources: [],
    passages: [],
  })

  const sections = sectionsOf()
  await act(async () =>
    sections[0]
      .querySelector<HTMLButtonElement>('[aria-label="Collapse round"]')!
      .click(),
  )
  expect(latest.onToggleExpand).toHaveBeenCalledExactlyOnceWith('one')

  await act(async () =>
    sections[1].querySelector<HTMLButtonElement>('[role="checkbox"]')!.click(),
  )
  expect(latest.onDocFilterChange).toHaveBeenCalledExactlyOnceWith('two', [])

  await act(async () => button('Retry').click())
  expect(latest.onRetryResults).toHaveBeenCalledExactlyOnceWith('two')

  await act(async () => button('More about one?').click())
  expect(latest.onPrefill).toHaveBeenCalledExactlyOnceWith('More about one?')

  await act(async () => root.render(list(transcript, latest)))
  await act(async () => button('Inspect chunk-two').click())
  const opened = toReferenceChunk(transcript.getMessages()[1].chunks[0])
  // Opened as what it is: found for the round, cited by nothing.
  expect(latest.onViewReference).toHaveBeenCalledExactlyOnceWith(
    opened,
    [opened],
    { cited: [], messageId: 'two' },
  )
  for (const handler of Object.values(first))
    expect(handler).not.toHaveBeenCalled()
})

it('says how long the unfinished part of a round is there', async () => {
  const kept =
    'What arrived stays only while this page is open. Copy what you need, or ask again.'
  const transcript = createSearchTranscript([
    round('one'),
    round('two', { summary: 'Part', phase: SearchExecutionPhase.STOPPED }),
  ])
  await act(async () => root.render(list(transcript)))
  const [finished, unfinished] = sectionsOf()
  expect(finished.textContent).not.toContain(kept)
  expect(unfinished.textContent).toContain(
    `Stopped receiving the reply.${kept}`,
  )
  await act(async () =>
    transcript.setMessages((turns) =>
      turns.map((turn) =>
        turn.id === 'two'
          ? {
              ...turn,
              phase: SearchExecutionPhase.ERROR,
              errorMessageKey: 'chat.stream.interrupted',
            }
          : turn,
      ),
    ),
  )
  expect(sectionsOf()[1].textContent).toContain(
    `Generation did not finish.${kept}`,
  )
  // Stopped before the first word there is nothing to keep.
  await act(async () =>
    transcript.setMessages([
      round('three', { summary: '', phase: SearchExecutionPhase.STOPPED }),
    ]),
  )
  expect(sectionsOf()[0].textContent).not.toContain('Stopped receiving the')
})

it('tells the passages of the search from those only the answer drew on', async () => {
  const source = (id: string) => ({
    id: `chunk-${id}`,
    content: 'Passage',
    document_id: `doc-${id}`,
  })
  const hits = ['a', 'b'].map(passage)
  const transcript = createSearchTranscript([
    round('one', {
      summary: 'So [ID:0][ID:2].',
      summaryReferences: [source('a'), source('c'), source('d')],
      chunks: hits,
      total: 2,
    }),
  ])
  await act(async () => root.render(list(transcript)))
  await openPassages()
  await act(async () => vi.dynamicImportSettled())
  const section = sectionsOf()[0]
  const tab = [...section.querySelectorAll('[role="tab"]')].find((item) =>
    item.textContent?.startsWith('Passages'),
  )
  // Two and two are the four the tab counts.
  expect(tab?.textContent).toBe('Passages4')
  expect(section.textContent).toContain('Retrieved 4 chunks, cited 2')
  expect(section.textContent).toContain('of 2 matches · 2 more from the answer')

  await act(async () =>
    transcript.setMessages([
      round('one', { summary: '', chunks: hits, total: 2 }),
    ]),
  )
  expect(sectionsOf()[0].textContent).toContain('of 2 matches')
  expect(sectionsOf()[0].textContent).not.toContain('from the answer')
})

it('adds a round without rendering the ones before it', async () => {
  const transcript = createSearchTranscript([round('one')])
  // The page opens a new round alone; here the choice is simply kept.
  await act(async () =>
    root.render(list(transcript, { expandedByTurnId: { one: true } })),
  )
  forget()
  await act(async () =>
    transcript.setMessages((turns) => [
      ...turns,
      round('two', { summary: '', isStreaming: true }),
    ]),
  )
  // The first round is no longer the latest, so it renders once for that.
  expect(drawn.rounds).toEqual(['one', 'two'])
  expect(drawn.summaries).toEqual([''])
  expect(drawn.sources).toEqual([])
  forget()
  await act(async () =>
    transcript.setMessages((turns) => [...turns, round('three')]),
  )
  expect(drawn.rounds).toEqual(['two', 'three'])
})

it('keeps the submitted scope on every round without showing private process text in collapsed previews', async () => {
  const transcript = createSearchTranscript([
    round('one', {
      summary: '<think>internal trace</think>Visible answer',
      kbIdsSnapshot: ['kb-old'],
    }),
    round('two', { kbIdsSnapshot: ['kb-new'] }),
  ])
  const knowledgeNames = new Map([
    ['kb-old', 'Old library'],
    ['kb-new', 'New library'],
  ])
  await act(async () =>
    root.render(list(transcript, { knowledgeNames, expandedByTurnId: {} })),
  )
  const [older, latest] = sectionsOf()
  expect(older.textContent).toContain('Old library')
  expect(older.textContent).toContain('Visible answer')
  expect(older.textContent).not.toContain('internal trace')
  expect(older.textContent).not.toContain('New library')
  expect(latest.textContent).toContain('New library')
})

it('keeps a focused source checkbox anchored through pending, failed and empty refinements', async () => {
  const docs = [round('one').docAggs[0], round('two').docAggs[0]]
  const transcript = createSearchTranscript([
    round('one', { docAggs: docs, chunks: [passage('one'), passage('two')] }),
  ])
  const options = { sourceOptions: { one: docs }, onDocFilterChange: vi.fn() }
  await act(async () => root.render(list(transcript, options)))
  await openPassages()
  const find = () =>
    host.querySelector<HTMLButtonElement>('fieldset [role="checkbox"]')
  const checkbox = find()!
  await act(async () => {
    checkbox.focus()
    checkbox.click()
  })
  expect(options.onDocFilterChange).toHaveBeenCalledWith('one', ['doc-two'])
  const checked = { ...options, docFilterByTurnId: { one: ['doc-two'] } }
  const retained = () => {
    expect(find()).toBe(checkbox)
    expect(document.activeElement).toBe(checkbox)
    expect(checkbox.getAttribute('aria-checked')).toBe('false')
    expect(host.querySelectorAll('fieldset [role="checkbox"]')).toHaveLength(2)
  }
  await act(async () =>
    root.render(list(transcript, { ...checked, refining: { one: true } })),
  )
  retained()
  await act(async () => {
    transcript.setMessages(() => [
      round('one', { docAggs: [], chunks: [], total: 0 }),
    ])
    root.render(
      list(transcript, { ...checked, refinementErrors: { one: true } }),
    )
  })
  retained()
  await act(async () => root.render(list(transcript, checked)))
  retained()
  await act(async () => checkbox.click())
  expect(options.onDocFilterChange).toHaveBeenLastCalledWith('one', [
    'doc-two',
    'doc-one',
  ])
})

it('keeps the last confirmed total and visible passage count while updating a filter', async () => {
  const docs = [round('one').docAggs[0], round('two').docAggs[0]]
  const transcript = createSearchTranscript([
    round('one', {
      docAggs: docs,
      chunks: [passage('one'), passage('two')],
      total: 37,
    }),
  ])
  const options = { sourceOptions: { one: docs } }
  await act(async () => root.render(list(transcript, options)))
  await openPassages()
  const section = sectionsOf()[0]
  const tab = section.querySelectorAll('[role="tab"]')[1]
  expect(section.textContent).toContain('of 37 matches')
  const filtered = { ...options, docFilterByTurnId: { one: ['doc-two'] } }
  await act(async () =>
    root.render(list(transcript, { ...filtered, refining: { one: true } })),
  )
  expect(section.getAttribute('aria-busy')).toBe('true')
  expect(section.textContent).toContain('Retrieving')
  expect(section.textContent).toContain('of 37 matches')
  expect(tab.textContent).toBe('Passages1/2')
  expect(section.textContent).not.toContain('Inspect chunk-one')
  await act(async () => {
    transcript.setMessages(() => [
      round('one', { chunks: [passage('two')], total: 8 }),
    ])
    root.render(list(transcript, filtered))
  })
  expect(section.textContent).toContain('of 8 matches')
  expect(tab.textContent).toBe('Passages1/1')
  await act(async () => {
    transcript.setMessages(() => [
      round('one', { chunks: [], docAggs: [], total: 0 }),
    ])
  })
  expect(section.textContent).toContain('of 0 matches')
  expect(tab.textContent).toBe('Passages0/0')
})

it('keeps both controls outside a long answer and brings back its last line after reopening', async () => {
  const summary = 'First paragraph.\n\n'.repeat(40) + 'Last line with a source.'
  const transcript = createSearchTranscript([round('one', { summary })])
  await act(async () => root.render(list(transcript)))
  const control = button('Collapse round')
  const title = button('Question one')
  const panel = document.getElementById(control.getAttribute('aria-controls')!)!
  expect(title.getAttribute('aria-controls')).toBe(panel.id)
  for (const toggle of [control, title]) {
    expect(panel.contains(toggle)).toBe(false)
    expect(
      toggle.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  }
  const closed = { expandedByTurnId: { one: false } }
  await act(async () => root.render(list(transcript, closed)))
  expect(panel.hidden).toBe(true)
  expect(control.getAttribute('aria-expanded')).toBe('false')
  await act(async () => root.render(list(transcript)))
  expect(panel.hidden).toBe(false)
  expect(panel.querySelector('[data-summary]')?.textContent).toBe(summary)
})
