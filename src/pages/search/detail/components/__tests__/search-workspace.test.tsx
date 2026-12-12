import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createStore } from 'zustand/vanilla'
import { setProductLanguage } from '@/locales/i18n'
import SearchChunkList from '../search-chunk-list'
import SearchDocFilterRail from '../search-doc-filter-rail'
import SearchStarterView from '../search-starter-view'
import SearchTurnItem from '../search-turn-item'
vi.mock('../search-summary-card', () => ({ default: () => null }))
vi.mock('../search-composer', () => ({ default: () => null }))
import {
  SearchExecutionMode,
  SearchExecutionPhase,
  SearchSourceMode,
  type SearchTurn,
} from '@/types/search'

let root: Root
let container: HTMLDivElement
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

it('keeps an explicitly empty document selection distinct from all sources', async () => {
  function Surface() {
    const [selected, setSelected] = useState<string[] | null>(null)
    return (
      <>
        <SearchDocFilterRail
          docAggs={[{ doc_id: 'one', doc_name: 'Evidence', count: 1 }]}
          selectedDocIds={selected}
          onSelectionChange={setSelected}
        />
        <output>{JSON.stringify(selected)}</output>
      </>
    )
  }
  await act(async () => root.render(<Surface />))
  const checkbox = () =>
    container.querySelector<HTMLButtonElement>('[role="checkbox"]')!
  expect(checkbox().getAttribute('aria-checked')).toBe('true')
  await act(async () => checkbox().click())
  expect(checkbox().getAttribute('aria-checked')).toBe('false')
  expect(container.querySelector('output')?.textContent).toBe('[]')
  const reset = Array.from(container.querySelectorAll('button')).find(
    (button) => button.textContent === 'Reset',
  )!
  await act(async () => reset.click())
  expect(checkbox().getAttribute('aria-checked')).toBe('true')
  expect(container.querySelector('output')?.textContent).toBe('null')
})

it('bounds the rendered source list and retains selection while paging', async () => {
  const docs = Array.from({ length: 500 }, (_, index) => ({
    doc_id: String(index),
    doc_name: `Document ${index}`,
    count: 1,
  }))
  await act(async () =>
    root.render(
      <SearchDocFilterRail
        docAggs={docs}
        selectedDocIds={['0', '499']}
        onSelectionChange={vi.fn()}
      />,
    ),
  )
  expect(container.querySelectorAll('[role="checkbox"]')).toHaveLength(100)
  await act(async () =>
    Array.from(container.querySelectorAll('button'))
      .find((button) => button.textContent === 'Next')!
      .click(),
  )
  expect(container.textContent).toContain('Document 100')
  expect(
    container.querySelectorAll('[role="checkbox"][aria-checked="true"]'),
  ).toHaveLength(0)
})

it('labels a stopped round without claiming completion or configured steps as executed', async () => {
  const turn: SearchTurn = {
    id: 'one',
    query: 'Question',
    executionMode: SearchExecutionMode.DEEP_RESEARCH,
    sourceMode: SearchSourceMode.KNOWLEDGE_BASE,
    summaryEnabled: false,
    relatedEnabled: false,
    mindmapEnabled: true,
    rerankEnabled: true,
    rerankModelId: '',
    rerankModelName: '',
    kbIdsSnapshot: [],
    summary: '',
    summaryReferences: [],
    isStreaming: false,
    chunks: [],
    docAggs: [],
    relatedQuestions: [],
    total: 0,
    phase: SearchExecutionPhase.STOPPED,
  }
  await act(async () =>
    root.render(
      <SearchTurnItem
        index={0}
        isLatest
        expanded
        turn={turn}
        selectedDocIds={null}
        onToggleExpand={vi.fn()}
        onDocFilterChange={vi.fn()}
        onPrefill={vi.fn()}
        onViewChunkDetail={vi.fn()}
        onViewSummaryReference={vi.fn()}
      />,
    ),
  )
  expect(container.textContent).toContain('Reception stopped')
  expect(container.textContent).not.toContain('Completed')
  expect(container.textContent).not.toContain('Reranked')
  expect(container.textContent).toContain('No retrieval response was received.')
  expect(container.textContent).not.toContain('No matching passages')
  expect(container.textContent).not.toContain('0 matches')
})

it('shows each passage with its file kind and all three scores, never a missing score as zero', async () => {
  const onViewDetail = vi.fn()
  const chunk = {
    chunk_id: 'c1',
    text: 'Hybrid retrieval weights',
    doc_id: 'd1',
    docnm_kwd: 'Retrieval guide.pdf',
    kb_id: 'kb',
    similarity: 0.824,
    vector_similarity: Number.NaN,
    term_similarity: 0.5,
  }
  await act(async () =>
    root.render(
      <SearchChunkList
        chunks={[chunk]}
        isLoading={false}
        onViewDetail={onViewDetail}
      />,
    ),
  )
  const tile = container.querySelector('[data-slot="file-kind-tile"]')
  expect(tile?.getAttribute('data-kind')).toBe('pdf')
  expect(container.textContent).toContain('Retrieval guide.pdf')
  const score = (series: string) =>
    container.querySelector(`[data-score="${series}"]`)
  expect(score('combined')?.textContent).toContain('82.4%')
  expect(score('vector')?.textContent).toContain('Unavailable')
  expect(score('vector')?.hasAttribute('data-unavailable')).toBe(true)
  expect(score('term')?.textContent).toContain('50.0%')
  await act(async () =>
    Array.from(container.querySelectorAll('button'))
      .find((button) => button.textContent === 'Inspect source')!
      .click(),
  )
  expect(onViewDetail).toHaveBeenCalledWith(chunk, [chunk])
})

it('offers start paths that prefill the question', async () => {
  const onPrefill = vi.fn()
  await act(async () =>
    root.render(
      <SearchStarterView
        isSearching={false}
        prefillVersion={0}
        draft={createStore<string>(() => '')}
        onSearch={vi.fn()}
        onStop={vi.fn()}
        onPrefill={onPrefill}
      />,
    ),
  )
  const paths = Array.from(container.querySelectorAll('li button'))
  expect(paths).toHaveLength(3)
  expect(paths[0]?.textContent).toContain('Add to draft')
  await act(async () => (paths[1] as HTMLButtonElement).click())
  expect(onPrefill).toHaveBeenCalledWith(
    expect.stringContaining('original passages'),
  )
})

it('filters document names locally and can isolate one match without losing off-page choices', async () => {
  const change = vi.fn()
  const docs = Array.from({ length: 120 }, (_, index) => ({
    doc_id: String(index),
    doc_name: `Source ${index}.pdf`,
    count: 1,
  }))
  await act(async () =>
    root.render(
      <SearchDocFilterRail
        docAggs={docs}
        selectedDocIds={['0', '119']}
        onSelectionChange={change}
        hasSummary
      />,
    ),
  )
  const input = container.querySelector<HTMLInputElement>(
    'input[type="search"]',
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, 'SOURCE 119')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(change).not.toHaveBeenCalled()
  expect(container.querySelectorAll('[role="checkbox"]')).toHaveLength(1)
  expect(container.textContent).toContain(
    'The summary and its citations stay as written.',
  )
  await act(async () =>
    container.querySelector<HTMLButtonElement>('[role="checkbox"]')!.click(),
  )
  expect(change).toHaveBeenCalledWith(['0'])
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>(
        '[aria-label="Show only Source 119.pdf"]',
      )!
      .click(),
  )
  expect(change).toHaveBeenLastCalledWith(['119'])
})
